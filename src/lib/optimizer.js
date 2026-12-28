import { toMinutes, overlaps } from "./timeUtils.js";

// A "pick" is one course with one chosen section:
// { courseId, courseName, professor, color, genderPref, constraintType, section }
// section: { day, start, end, code, gender }

export function evaluateCombo(chosen, settings) {
  const idealStart = toMinutes(settings.earliestPref) ?? 480;
  const idealEnd = toMinutes(settings.latestPref) ?? 1080;

  const byDay = {};
  chosen.forEach((cs) => {
    (byDay[cs.section.day] = byDay[cs.section.day] || []).push(cs);
  });

  const universityDays = Object.keys(byDay).length;
  let totalGap = 0;
  let maxGap = 0;
  let totalSpan = 0;

  Object.values(byDay).forEach((list) => {
    list.sort((a, b) => toMinutes(a.section.start) - toMinutes(b.section.start));
    for (let i = 1; i < list.length; i++) {
      const gap = toMinutes(list[i].section.start) - toMinutes(list[i - 1].section.end);
      if (gap > 0) {
        totalGap += gap;
        if (gap > maxGap) maxGap = gap;
      }
    }
    if (list.length) {
      totalSpan +=
        toMinutes(list[list.length - 1].section.end) - toMinutes(list[0].section.start);
    }
  });

  let earlyLate = 0;
  let genderMismatch = 0;
  chosen.forEach((cs) => {
    const s = toMinutes(cs.section.start);
    const e = toMinutes(cs.section.end);
    if (s < idealStart) earlyLate += idealStart - s;
    if (e > idealEnd) earlyLate += e - idealEnd;
    if (
      cs.genderPref &&
      cs.genderPref !== "any" &&
      cs.constraintType === "prefer" &&
      cs.section.gender &&
      cs.section.gender !== "any" &&
      cs.section.gender !== cs.genderPref
    ) {
      genderMismatch += 1;
    }
  });

  return { universityDays, totalGap, maxGap, totalSpan, earlyLate, genderMismatch, byDay };
}

export function compareMetrics(a, b) {
  const ta = [a.universityDays, a.totalGap, a.maxGap, a.totalSpan, a.earlyLate, a.genderMismatch];
  const tb = [b.universityDays, b.totalGap, b.maxGap, b.totalSpan, b.earlyLate, b.genderMismatch];
  for (let i = 0; i < ta.length; i++) {
    if (ta[i] !== tb[i]) return ta[i] - tb[i];
  }
  return 0;
}

function insertTop(top, candidate, K) {
  if (top.length < K) {
    top.push(candidate);
    top.sort((a, b) => compareMetrics(a.metrics, b.metrics));
    return;
  }
  if (compareMetrics(candidate.metrics, top[top.length - 1].metrics) < 0) {
    top[top.length - 1] = candidate;
    top.sort((a, b) => compareMetrics(a.metrics, b.metrics));
  }
}

export function findConflictPairs(courses) {
  const conflicts = [];
  for (let i = 0; i < courses.length; i++) {
    for (let j = i + 1; j < courses.length; j++) {
      const A = courses[i];
      const B = courses[j];
      let compatible = false;
      for (const sa of A.filtered) {
        for (const sb of B.filtered) {
          if (!overlaps(sa, sb)) {
            compatible = true;
            break;
          }
        }
        if (compatible) break;
      }
      if (!compatible) conflicts.push([A.name, B.name]);
    }
  }
  return conflicts;
}

const NODE_CAP = 700000;
const TOP_K = 15;

// courses: [{ id, name, professor, color, genderPref, constraintType, sections: [section,...] }]
// Each course must already be narrowed to ONE selected professor's sections upstream.
export function runOptimization(courses, settings) {
  if (!courses.length) return { success: false, reasons: ["حداقل یک درس انتخاب کنید."] };
  const filteredCourses = courses.map((c) => {
    let filtered = c.sections;
    if (c.constraintType === "strict" && c.genderPref !== "any") {
      filtered = c.sections.filter(
        (s) => !s.gender || s.gender === "any" || s.gender === c.genderPref
      );
    }
    return { ...c, filtered };
  });

  const empty = filteredCourses.find((c) => c.filtered.length === 0);
  if (empty) {
    return {
      success: false,
      reasons: [
        `هیچ سکشنی برای «${empty.name}» با محدودیت جنسیتی الزامی انتخاب‌شده همخوانی ندارد.`,
      ],
    };
  }

  const top = [];
  let validCount = 0;
  let nodeCount = 0;
  let truncated = false;
  const maxDays = Number(settings.maxDays) || null;

  function backtrack(idx, chosen) {
    if (truncated) return;
    nodeCount++;
    if (nodeCount > NODE_CAP) {
      truncated = true;
      return;
    }
    if (idx === filteredCourses.length) {

      const metrics = evaluateCombo(chosen, settings);
      if (maxDays && metrics.universityDays > maxDays) return;
      validCount++;
      insertTop(top, { sections: [...chosen], metrics }, TOP_K);
      return;
    }
    const course = filteredCourses[idx];
    for (const sec of course.filtered) {
      if (maxDays && new Set([...chosen.map(p => p.section.day), sec.day]).size > maxDays) continue;
      let conflict = false;
      for (const cs of chosen) {
        if (overlaps(cs.section, sec)) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;
      chosen.push({
        courseId: course.id,
        courseName: course.name,
        professor: course.professor,
        color: course.color,
        genderPref: course.genderPref,
        constraintType: course.constraintType,
        section: sec,
      });
      backtrack(idx + 1, chosen);
      chosen.pop();
      if (truncated) return;
    }
  }

  backtrack(0, []);

  if (top.length === 0) {
    if (truncated) return { success: false, truncated, reasons: ["جستجو پیش از یافتن پاسخ به سقف محاسبات رسید. تعداد گزینه‌ها را کمتر کنید."] };
    const conflicts = findConflictPairs(filteredCourses);
    const reasons = conflicts.length
      ? conflicts.map(([a, b]) => `درس «${a}» و «${b}» در هیچ ترکیبی بدون تداخل قرار نمی‌گیرند.`)
      : maxDays
      ? [`با محدودیت «حداکثر ${maxDays} روز حضور» هیچ برنامه‌ی معتبری پیدا نشد. سقف روز را افزایش بده.`]
      : ["هیچ ترکیب بدون تداخلی با اطلاعات فعلی پیدا نشد."];
    return { success: false, reasons };
  }

  top.sort((a, b) => compareMetrics(a.metrics, b.metrics));
  return { success: true, options: top, validCount, truncated };
}
