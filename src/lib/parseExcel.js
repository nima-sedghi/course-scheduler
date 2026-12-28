import * as XLSX from "xlsx";
import { findHeaderRowIndex, buildColumnMap, rowsToSections } from "./parseTabular";

export async function parseExcelFile(file) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sections = [];
  const warnings = [];

  wb.SheetNames.forEach((sheetName) => {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: false });
    if (!rows.length) return;

    const headerIdx = findHeaderRowIndex(rows);
    if (headerIdx === -1) {
      warnings.push(`شیت «${sheetName}» در فایل ${file.name}: هدر شناسایی نشد و رد شد.`);
      return;
    }
    const colMap = buildColumnMap(rows[headerIdx]);
    if (colMap.courseName == null) {
      warnings.push(`شیت «${sheetName}» در فایل ${file.name}: ستون «نام درس» پیدا نشد و رد شد.`);
      return;
    }
    const rowsOut = rowsToSections(rows, headerIdx, colMap, file.name);
    sections.push(...rowsOut);
  });

  return { sections, warnings };
}
