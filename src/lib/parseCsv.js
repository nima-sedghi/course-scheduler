import Papa from "papaparse";
import { findHeaderRowIndex, buildColumnMap, rowsToSections } from "./parseTabular";

export function parseCsvFile(file) {
  return new Promise((resolve) => {
    Papa.parse(file, {
      header: false,
      skipEmptyLines: true,
      encoding: "UTF-8",
      complete: (result) => {
        const rows = result.data || [];
        const warnings = [];
        const headerIdx = findHeaderRowIndex(rows);
        if (headerIdx === -1) {
          warnings.push(`فایل ${file.name}: هدر شناسایی نشد.`);
          resolve({ sections: [], warnings });
          return;
        }
        const colMap = buildColumnMap(rows[headerIdx]);
        if (colMap.courseName == null) {
          warnings.push(`فایل ${file.name}: ستون «نام درس» پیدا نشد.`);
          resolve({ sections: [], warnings });
          return;
        }
        const sections = rowsToSections(rows, headerIdx, colMap, file.name);
        resolve({ sections, warnings });
      },
      error: () => {
        resolve({ sections: [], warnings: [`فایل ${file.name}: خطا در خواندن CSV.`] });
      },
    });
  });
}
