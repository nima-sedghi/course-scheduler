import { looseKey } from "./normalize";

// Merges sections parsed from any number of files (PDF + Excel + CSV) into
// one deduplicated catalog of courses -> professors -> sections. Grouping
// key prefers courseCode (most reliable); falls back to a normalized course
// name when no code is present.
export function buildCatalog(allSections) {
  const seen = new Set();
  const deduped = [];
  allSections.forEach((s) => {
    const dupKey = `${s.courseCode}|${s.sectionCode}|${s.day}|${s.start}|${s.end}`;
    if (seen.has(dupKey)) return;
    seen.add(dupKey);
    deduped.push(s);
  });

  const byCourse = new Map();
  deduped.forEach((s) => {
    const courseKey = s.courseCode ? `code:${s.courseCode}` : `name:${looseKey(s.courseName)}`;
    if (!byCourse.has(courseKey)) {
      byCourse.set(courseKey, {
        key: courseKey,
        name: s.courseName,
        code: s.courseCode || null,
        professors: new Map(),
      });
    }
    const course = byCourse.get(courseKey);
    const profKey = looseKey(s.professor) || "(نامشخص)";
    if (!course.professors.has(profKey)) {
      course.professors.set(profKey, {
        name: s.professor || "نامشخص",
        sections: [],
      });
    }
    course.professors.get(profKey).sections.push(s);
  });

  return Array.from(byCourse.values()).map((c) => ({
    key: c.key,
    name: c.name,
    code: c.code,
    professors: Array.from(c.professors.values()).sort((a, b) => b.sections.length - a.sections.length),
    totalSections: Array.from(c.professors.values()).reduce((sum, p) => sum + p.sections.length, 0),
  })).sort((a, b) => a.name.localeCompare(b.name, "fa"));
}
