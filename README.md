# AI-Powered Automatic Employee Attendance App

Production-ready, privacy-first employee attendance platform built with **Next.js (App Router + TypeScript + Tailwind CSS)**, **Supabase (PostgreSQL + pgvector + Auth + Edge Functions + RLS)**, and a **server-side Biometric Verification Microservice (FastAPI + InsightFace + Anti-Spoofing)** operating in **Asia/Kolkata (IST)**.

---

## Architecture Highlights
- **Zero Biometrics in Browser:** Face embeddings (`vector(512)`) live exclusively in `public.face_profiles` with Row Level Security blocking all `anon` and `authenticated` clients. Only Supabase Edge Functions using the `service_role` key read/write templates.
- **Server-Side Timestamps & Shift Engine:** All check-in, check-out, and break timestamps are generated on the PostgreSQL server (`now()`), anchored to `Asia/Kolkata` (including overnight shifts), with automatic late, early departure, half-day, break deduction, overtime, and missing check-out detection.
- **Consent-First Compliance:** Enrollment requires an active recorded consent row (`biometric_consents`). Employees may opt into non-biometric check-in or withdraw consent at any time, immediately purging facial embeddings.
- **Authorized Kiosk & Fallback:** Kiosks authenticate via provisioned device tokens (`kiosk_devices`), detect multiple faces, check liveness & confidence thresholds, prevent duplicates via configurable cooldowns, and offer a supervised manual fallback (`Employee Code + PIN`) if camera/recognition/network fails.

---

## Quick Start (From Zero to Running)

### Prerequisites
1. **Node.js 20+** (`https://nodejs.org`)
2. **Supabase Account** (`https://supabase.com`) + **Supabase CLI** (`npm i -g supabase`)
3. **Python 3.10+** or **Docker** (for the Biometric Service)

### Step 1: Create Your Supabase Project
1. Log in to Supabase and create a new project (choose Mumbai `ap-south-1` for lowest IST latency).
2. In **Project Settings -> API**, copy:
   - `Project URL`
   - `anon public` key
   - `service_role` secret key (never expose to browser!)

### Step 2: Run Database Migrations
In the Supabase Dashboard **SQL Editor**, run the three migration files in order:
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_rls_policies.sql`
3. `supabase/migrations/0003_functions_and_attendance_engine.sql`

*(Optional)* Run `supabase/tests/rls_verification.sql` to verify RLS isolation.

### Step 3: Create Your First Admin Account
1. In Supabase Dashboard -> **Authentication -> Users -> Add User**, create your admin email and password (check "Auto Confirm User").
2. Copy the created user's UUID and run this in the SQL Editor:
```sql
INSERT INTO public.profiles (id, employee_code, full_name, email, role, is_active)
VALUES ('<PASTE-AUTH-USER-UUID>', 'EMP-001', 'System Admin', 'admin@yourcompany.com', 'admin', true)
ON CONFLICT (id) DO UPDATE SET role = 'admin', is_active = true;
```

### Step 4: Start the Biometric Service
```bash
cd biometric-service
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
export BIOMETRIC_API_KEY="change-me-to-a-long-random-secret"
uvicorn main:app --host 0.0.0.0 --port 8000
```
*(Or via Docker: `docker build -t biometric-service . && docker run -p 8000:8000 -e BIOMETRIC_API_KEY=change-me biometric-service`)*

### Step 5: Deploy Supabase Edge Functions
```bash
supabase login
supabase link --project-ref <YOUR_PROJECT_REF>
supabase secrets set BIOMETRIC_SERVICE_URL=https://your-biometric-host.example.com
supabase secrets set BIOMETRIC_API_KEY=change-me-to-a-long-random-secret
supabase functions deploy enroll-face withdraw-consent kiosk-verify create-employee flag-missing-checkouts
```

### Step 6: Configure & Run the Next.js App
```bash
cp .env.example .env.local
# Fill in your Supabase URL, keys, and Biometric Service URL/key
npm install
npm run dev
```
Open `http://localhost:3000`, log in with your Admin credentials, configure Company Settings, Shifts, Departments, provision a Kiosk Device, enroll employees after recording consent, and launch `/kiosk`.
