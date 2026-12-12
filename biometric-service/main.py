import base64
import os
from typing import List, Optional
import cv2
import numpy as np
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
from insightface.app import FaceAnalysis

API_KEY = os.environ.get("BIOMETRIC_API_KEY", "change-me-to-a-long-random-secret")
MODEL_NAME = os.environ.get("INSIGHTFACE_MODEL", "buffalo_l")

app = FastAPI(title="Biometric Verification & Liveness Service", version="1.0.0")

# Initialize InsightFace detector + ArcFace 512-dim recognition model
face_app = FaceAnalysis(name=MODEL_NAME, providers=["CPUExecutionProvider"])
face_app.prepare(ctx_id=0, det_size=(640, 640))


class ExtractRequest(BaseModel):
    frame_base64: str


class EnrollRequest(BaseModel):
    frames_base64: List[str]


def verify_api_key(x_api_key: Optional[str]):
    if not x_api_key or x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid biometric API key")


def decode_base64_image(b64_str: str) -> np.ndarray:
    if "," in b64_str:
        b64_str = b64_str.split(",", 1)[1]
    img_bytes = base64.b64decode(b64_str)
    arr = np.frombuffer(img_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Invalid image payload")
    return img


def check_quality_and_liveness(img: np.ndarray, bbox: np.ndarray, det_score: float):
    """
    Performs image quality validation (face size, sharpness/Laplacian variance,
    brightness) and passive anti-spoofing heuristics (HSV/YCrCb color-space
    moire/specular texture analysis). For enterprise deployments, plug an ONNX
    MiniFASNet / Silent-Face-Anti-Spoofing model directly into this hook.
    """
    h, w = img.shape[:2]
    x1, y1, x2, y2 = [max(0, int(v)) for v in bbox]
    x2, y2 = min(w, x2), min(h, y2)
    face_w, face_h = x2 - x1, y2 - y1

    if det_score < 0.65:
        return False, "Low face detection confidence", False
    if face_w < 80 or face_h < 80:
        return False, "Face too far from camera", False

    crop = img[y1:y2, x1:x2]
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(np.mean(gray))

    if blur_score < 35.0:
        return False, "Image too blurry — hold steady", False
    if brightness < 40.0 or brightness > 235.0:
        return False, "Poor lighting — adjust position", False

    # Passive liveness heuristic: inspect high-frequency reflection & color variance
    ycrcb = cv2.cvtColor(crop, cv2.COLOR_BGR2YCrCb)
    cr_std = float(np.std(ycrcb[:, :, 1]))
    cb_std = float(np.std(ycrcb[:, :, 2]))
    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
    sat_mean = float(np.mean(hsv[:, :, 1]))

    # Reject flat printed grayscale photos or washed-out phone screen glare
    liveness_passed = (cr_std > 4.5 and cb_std > 3.5 and sat_mean > 15.0 and blur_score < 3500.0)
    return True, "ok", liveness_passed


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_NAME}


@app.post("/api/v1/extract")
def extract_faces(payload: ExtractRequest, x_api_key: Optional[str] = Header(default=None)):
    verify_api_key(x_api_key)
    img = decode_base64_image(payload.frame_base64)
    detected = face_app.get(img)

    faces_out = []
    for f in detected:
        quality_ok, reason, liveness_passed = check_quality_and_liveness(img, f.bbox, float(f.det_score))
        norm_emb = f.normed_embedding
        faces_out.append({
            "bbox": [int(v) for v in f.bbox],
            "det_score": round(float(f.det_score), 4),
            "quality_ok": quality_ok,
            "quality_reason": reason,
            "liveness_passed": liveness_passed,
            "embedding": norm_emb.tolist() if quality_ok and liveness_passed else [],
        })

    return {"model_version": f"insightface-{MODEL_NAME}", "faces": faces_out}


@app.post("/api/v1/enroll")
def enroll_face(payload: EnrollRequest, x_api_key: Optional[str] = Header(default=None)):
    verify_api_key(x_api_key)
    if not payload.frames_base64:
        raise HTTPException(status_code=400, detail="At least one sample frame is required")

    embeddings = []
    for idx, frame_b64 in enumerate(payload.frames_base64):
        img = decode_base64_image(frame_b64)
        detected = face_app.get(img)
        if len(detected) != 1:
            raise HTTPException(
                status_code=422,
                detail=f"Sample {idx + 1} must contain exactly one face (found {len(detected)})."
            )
        f = detected[0]
        quality_ok, reason, liveness_passed = check_quality_and_liveness(img, f.bbox, float(f.det_score))
        if not quality_ok:
            raise HTTPException(status_code=422, detail=f"Sample {idx + 1}: {reason}")
        if not liveness_passed:
            raise HTTPException(status_code=422, detail=f"Sample {idx + 1} failed liveness verification.")
        embeddings.append(f.normed_embedding)

    # Average normalized embeddings across samples and re-normalize to unit length
    mean_emb = np.mean(np.stack(embeddings, axis=0), axis=0)
    mean_emb = mean_emb / np.linalg.norm(mean_emb)

    return {
        "model_version": f"insightface-{MODEL_NAME}",
        "sample_count": len(embeddings),
        "embedding": mean_emb.tolist(),
    }
