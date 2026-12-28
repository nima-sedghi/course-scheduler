import { looseKey } from "./normalize.js";
import { extractDayTimeMatches, mergeDayTimeMatches } from "./timeUtils.js";

// Alias keywords per logical field. Matching is "does the normalized header
// cell CONTAIN this keyword" — order matters, first field with a hit on a
// given column wins, and each column is only assigned once.
const FIELD_ALIASES = [
  ["courseCode", ["کد درس", "کددرس"]],
  ["sectionCode", ["کد ارائه", "کدارائه"]],
  ["courseName", ["نام درس"]],
  ["professor", ["نام استاد", "استاد"]],
  ["schedule", ["زمانبندی", "زمان بندی", "روز", "ساعت"]],
  ["gender", ["جنسیت"]],
  ["type", ["نوع درس"]],
  ["level", ["مقطع"]],
  ["offeringType", ["نوع ارائه"]],
  ["location", ["مکان برگزاری", "محل برگزاری", "مکان"]],
  ["capacity", ["حداکثر ظرفیت", "ظرفیت"]],
  ["units", ["تعداد واحد", "واحد نظری", "واحد عملی"]],
  ["deptGroup", ["گروه آموزشی"]],
];

// Score how "header-like" a row is: count of cells that hit a known alias.
function scoreHeaderRow(row) {
  let score = 0;
  for (const cell of row) {
    if (cell == null) continue;
    const norm = looseKey(String(cell));
    if (!norm) continue;
    for (const [, aliases] of FIELD_ALIASES) {
      if (aliases.some((a) => norm.includes(looseKey(a)))) {
        score++;
        break;
      }
    }
  }
  return score;
}

export function findHeaderRowIndex(rows, maxScan = 15) {
  let bestIdx = -1;
  let bestScore = 0;
  for (let i = 0; i < Math.min(maxScan, rows.length); i++) {
    const s = scoreHeaderRow(rows[i] || []);
    if (s > bestScore) {
      bestScore = s;
      bestIdx = i;
    }
  }
  return bestScore >= 3 ? bestIdx : -1;
}

export function buildColumnMap(headerRow) {
  const map = {};
  const usedCols = new Set();
  headerRow.forEach((cell, colIdx) => {
    if (cell == null || usedCols.has(colIdx)) return;
    const norm = looseKey(String(cell));
    if (!norm) return;
    for (const [field, aliases] of FIELD_ALIASES) {
      if (map[field] != null) continue; // first matching column wins for a field
      if (aliases.some((a) => norm.includes(looseKey(a)))) {
        map[field] = colIdx;
        usedCols.add(colIdx);
        break;
      }
    }
  });
  return map;
}

// Turns header-mapped raw rows into normalized {courseName, courseCode,
// sectionCode, professor, day, start, end, gender, location, capacity,
// level, type, sourceFile} entries — one per day the section actually meets.
export function rowsToSections(rows, headerIdx, colMap, sourceFile) {
  const out = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((c) => c == null || String(c).trim() === "")) continue;

    const get = (field) => (colMap[field] != null ? row[colMap[field]] : null);
    const courseName = get("courseName");
    if (!courseName || !String(courseName).trim()) continue;

    const scheduleRaw = get("schedule");
    let dayTimes = extractDayTimeMatches(scheduleRaw != null ? String(scheduleRaw) : "");
    dayTimes = mergeDayTimeMatches(dayTimes);
    if (dayTimes.length === 0) continue; // can't schedule a section with no day/time

    const genderRaw = get("gender");
    let gender = "any";
    if (genderRaw) {
      const g = looseKey(String(genderRaw));
      if (g.includes("زن")) gender = "female";
      else if (g.includes("مرد")) gender = "male";
    }

    dayTimes.forEach((dt) => {
      out.push({
        courseName: String(courseName).trim(),
        courseCode: get("courseCode") != null ? String(get("courseCode")).trim() : null,
        sectionCode: get("sectionCode") != null ? String(get("sectionCode")).trim() : `r${r}`,
        professor: get("professor") ? String(get("professor")).trim() : "",
        day: dt.day,
        start: dt.start,
        end: dt.end,
        gender,
        location: get("location") ? String(get("location")).trim() : "",
        capacity: get("capacity") != null ? String(get("capacity")).trim() : "",
        level: get("level") ? String(get("level")).trim() : "",
        type: get("type") ? String(get("type")).trim() : "",
        sourceFile,
      });
    });
  }
  return out;
}
