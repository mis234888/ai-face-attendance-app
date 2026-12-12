import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface ReportRow {
  Date: string;
  "Employee Code": string;
  "Employee Name": string;
  Department: string;
  "Check In (IST)": string;
  "Check Out (IST)": string;
  "Work Hours": string;
  "Late (mins)": number;
  "Early Dep (mins)": number;
  "Overtime (mins)": number;
  Status: string;
}

export function exportToCsv(rows: ReportRow[], filename: string) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(","),
    ...rows.map((r) =>
      headers
        .map((h) => `"${String((r as unknown as Record<string, unknown>)[h] ?? "").replace(/"/g, '""')}"`)
        .join(",")
    ),
  ];
  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportToExcel(rows: ReportRow[], filename: string) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Attendance Report");
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportToPdf(rows: ReportRow[], title: string, filename: string) {
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(14);
  doc.text(title, 14, 15);
  doc.setFontSize(9);
  doc.text(`Generated (IST): ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`, 14, 21);

  if (rows.length > 0) {
    const head = [Object.keys(rows[0])];
    const body = rows.map((r) => Object.values(r).map((v) => String(v ?? "")));
    autoTable(doc, {
      startY: 26,
      head,
      body,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [29, 78, 216] },
    });
  }
  doc.save(`${filename}.pdf`);
}
