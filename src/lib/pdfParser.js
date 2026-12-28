import * as pdfjsLib from "pdfjs-dist/build/pdf.mjs";
// Vite-friendly worker URL import.
import pdfjsWorkerUrl from "pdfjs-dist/build/pdf.worker.mjs?url";
import { canonicalDay } from "./timeUtils";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

// --- 1) Extract raw lines from the PDF ---
// pdf.js returns each word with correct internal character order, but for
// these real Iranian university exports the WORDS of an RTL line come out
// in left-to-right visual order (mirrored) rather than logical reading
// order. Items on the same visual row also don't always share an identical
// y — sub-pixel baseline differences are common — so rows are clustered by
// y with a small tolerance rather than exact equality.
const Y_TOLERANCE = 3;

async function extractRawLines(file) {
  const buf = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buf }).promise;
  const lines = [];
  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const items = content.items
      .filter((i) => i.str && i.str.trim())
      .map((i) => ({ x: i.transform[4], y: i.transform[5], str: i.str }))
      .sort((a, b) => b.y - a.y);

    const clusters = [];
    items.forEach((it) => {
      let cluster = clusters.find((c) => Math.abs(c.y - it.y) <= Y_TOLERANCE);
      if (!cluster) {
        cluster = { y: it.y, items: [] };
        clusters.push(cluster);
      }
      cluster.items.push(it);
    });

    clusters.forEach((cluster) => {
      const sorted = cluster.items.sort((a, b) => a.x - b.x);
      const words = sorted.map((i) => i.str).join(" ").split(/\s+/).filter(Boolean);
      // Reverse WORD order only — each word's own characters (including
      // numbers/times) are already correct and must not be touched.
      const line = words.reverse().join(" ");
      if (line) lines.push(line);
    });
  }
  return lines;
}

const DEGREE_RE = /كارشناسي\s+(ناپيوسته|پيوسته)|کارشناسی\s+(ناپیوسته|پیوسته)/;
const DELIVERY_RE = /(ارائه\s+تركيبي\s+در\s+واحد\s+منتخب|ارائه\s+ترکیبی\s+در\s+واحد\s+منتخب|حضوري|حضوری)/;

// Day+time anchor — reuses the same day-alias list as the tabular parser so
// both pipelines recognize a day the same way.
const DAY_WORDS = [
  "شنبه", "یکشنبه", "يكشنبه", "يك شنبه", "یک شنبه",
  "دوشنبه", "دو شنبه", "سه شنبه", "سه‌شنبه", "سهشنبه",
  "چهارشنبه", "چهار شنبه", "پنجشنبه", "پنج شنبه", "پنج‌شنبه", "جمعه",
];
const DAY_PATTERN = DAY_WORDS.sort((a, b) => b.length - a.length)
  .map((d) => d.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");
const TIME_ANCHOR_RE = new RegExp(
  `(${DAY_PATTERN})\\s+از\\s+(\\d{1,2}:\\d{2})\\s+تا\\s+(\\d{1,2}:\\d{2})`
);

// Parses everything from the group-code prefix through the session type
// (نظري/عملي) marker. Returns the trailing `remainder` too — for scheduled
// rows that remainder is empty (the day/time anchor already bounds `before`
// right at the session marker); for unscheduled rows (no day/time in the
// source at all) the remainder IS the professor+courseName+codes blob, so
// callers must use it as `after` instead of slicing the raw line themselves.
function parseBefore(before) {
  const dm = DEGREE_RE.exec(before);
  let level = null;
  let genderRaw = null;
  let sessionType = null;
  let location = "";
  let remainder = "";
  if (dm) {
    level = (dm[1] || dm[2]) === "پيوسته" || (dm[1] || dm[2]) === "پیوسته" ? "پیوسته" : "ناپیوسته";
    const head = before.slice(0, dm.index).trim();
    const tail = before.slice(dm.index + dm[0].length).trim();
    const parts = tail.split(/\s+/).filter(Boolean);
    if (parts[0] === "زن" || parts[0] === "مرد") {
      genderRaw = parts.shift();
    }
    if (parts[0] === "نظري" || parts[0] === "نظري_عملي" || parts[0] === "عملي" ||
        parts[0] === "نظری" || parts[0] === "نظری_عملی" || parts[0] === "عملی") {
      sessionType = parts.shift();
    }
    remainder = parts.join(" ").trim();
    const dv = DELIVERY_RE.exec(head);
    if (dv) location = head.slice(dv.index + dv[0].length).trim();
  }
  let gender = "any";
  if (genderRaw === "زن") gender = "female";
  else if (genderRaw === "مرد") gender = "male";
  return { level, gender, sessionType, location, remainder };
}

// Splits the trailing "<professor> <courseName> <sectionCode> <courseCode>"
// blob. The two codes are usually the last two whitespace tokens, but real
// rows sometimes glue the section code onto the previous word with no space
// (e.g. "...دانشگاهي)17517544 55006") — peel a trailing digit run off in
// that case rather than losing it.
function splitTrailingCodes(after) {
  const tokens = after.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return { blob: after, sectionCode: null, courseCode: null };
  const courseCode = tokens.pop();
  let secTok = tokens.pop();
  let sectionCode = secTok;
  const m = secTok.match(/^(.*?)(\d[\w]*)$/);
  if (m && m[1] && m[2] && m[1] !== secTok) {
    tokens.push(m[1]);
    sectionCode = m[2];
  }
  return { blob: tokens.join(" ").trim(), sectionCode, courseCode };
}

// Finds the longest common trailing word-sequence across every blob that
// shares a course code — since the course name is constant for a code and
// only the professor varies, that common suffix IS the course name.
function commonSuffixWords(blobs) {
  const wordLists = blobs.map((b) => b.split(/\s+/).filter(Boolean));
  const minLen = Math.min(...wordLists.map((w) => w.length));
  const suffix = [];
  for (let i = 1; i <= minLen; i++) {
    const candidate = wordLists[0][wordLists[0].length - i];
    if (wordLists.every((w) => w[w.length - i] === candidate)) suffix.unshift(candidate);
    else break;
  }
  return suffix;
}

export async function parsePdfFile(file) {
  const fixed = (await extractRawLines(file)).filter((l) => l.length > 5);

  const parsedRows = [];
  const warnings = [];
  let unscheduledCount = 0;

  fixed.forEach((line) => {
    const anchor = TIME_ANCHOR_RE.exec(line);
    let before, after, day, start, end;
    if (anchor) {
      before = line.slice(0, anchor.index).trim();
      after = line.slice(anchor.index + anchor[0].length).trim();
      day = canonicalDay(anchor[1]);
      start = anchor[2];
      end = anchor[3];
    } else {
      // No schedule found — real "حل تمرین" (recitation) rows genuinely have
      // no day/time in the source. Still try to pull codes/professor/course
      // name so the section is at least visible to the user, just excluded
      // from time-based optimization.
      const dm = DEGREE_RE.exec(line);
      if (!dm) return; // unrecognizable line, skip
      before = line;
      day = null;
      start = null;
      end = null;
      unscheduledCount++;
    }
    const meta = parseBefore(before);
    // For unscheduled rows `after` was never sliced off the raw line — it's
    // exactly the remainder parseBefore left after consuming gender/session.
    if (!anchor) after = meta.remainder;
    const { blob, sectionCode, courseCode } = splitTrailingCodes(after);
    if (!courseCode) return;
    parsedRows.push({ blob, sectionCode, courseCode, day, start, end, ...meta, sourceFile: file.name });
  });

  // Group by course code to split professor from course name.
  const byCode = new Map();
  parsedRows.forEach((r) => {
    if (!byCode.has(r.courseCode)) byCode.set(r.courseCode, []);
    byCode.get(r.courseCode).push(r);
  });

  const sections = [];
  let ambiguousGroups = 0;
  byCode.forEach((rows, code) => {
    let courseNameWords = [];
    if (rows.length >= 2) {
      courseNameWords = commonSuffixWords(rows.map((r) => r.blob));
    }
    if (courseNameWords.length === 0) {
      // Singleton group or no common suffix found — best effort: keep the
      // whole blob as the course name and leave professor blank so it's
      // clearly flagged for the user to fix manually in the preview step.
      ambiguousGroups++;
    }
    rows.forEach((r) => {
      let courseName, professor;
      if (courseNameWords.length > 0) {
        const words = r.blob.split(/\s+/).filter(Boolean);
        courseName = courseNameWords.join(" ");
        professor = words.slice(0, words.length - courseNameWords.length).join(" ").trim();
      } else {
        courseName = r.blob;
        professor = "";
      }
      if (!courseName) return;
      sections.push({
        courseName,
        courseCode: code,
        sectionCode: r.sectionCode || `pdf-${sections.length}`,
        professor,
        day: r.day,
        start: r.start,
        end: r.end,
        gender: r.gender,
        location: r.location,
        level: r.level || "",
        type: r.sessionType || "",
        sourceFile: r.sourceFile,
        scheduled: !!r.day,
      });
    });
  });

  if (unscheduledCount > 0) {
    warnings.push(`${unscheduledCount} ردیف بدون روز/ساعت مشخص در فایل ${file.name} پیدا شد (مثلاً کلاس‌های حل تمرین) — این‌ها قابل انتخابند ولی در بهینه‌سازی زمان اثر ندارند.`);
  }
  if (ambiguousGroups > 0) {
    warnings.push(`برای ${ambiguousGroups} کد درس در فایل ${file.name}، تفکیک نام استاد از نام درس مطمئن نبود — این موارد را در مرحله پیش‌نمایش بررسی و در صورت نیاز اصلاح کن.`);
  }

  return { sections, warnings };
}
