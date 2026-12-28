export const DAYS = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
];

// Maps the many ways a weekday shows up in real university exports
// (with/without ZWNJ, with/without a space, Arabic ي) to a canonical DAYS entry.
const DAY_ALIASES = {
  "شنبه": "شنبه",
  "یکشنبه": "یکشنبه",
  "يكشنبه": "یکشنبه",
  "يك شنبه": "یکشنبه",
  "یک شنبه": "یکشنبه",
  "دوشنبه": "دوشنبه",
  "دو شنبه": "دوشنبه",
  "سه شنبه": "سه‌شنبه",
  "سه‌شنبه": "سه‌شنبه",
  "سهشنبه": "سه‌شنبه",
  "چهارشنبه": "چهارشنبه",
  "چهار شنبه": "چهارشنبه",
  "پنجشنبه": "پنجشنبه",
  "پنج شنبه": "پنجشنبه",
  "پنج‌شنبه": "پنجشنبه",
  "جمعه": "جمعه",
};

export function canonicalDay(raw) {
  if (!raw) return null;
  const cleaned = String(raw).replace(/[\u200c\u200b]/g, " ").replace(/\s+/g, " ").trim();
  if (DAY_ALIASES[cleaned]) return DAY_ALIASES[cleaned];
  // try without any spaces at all
  const noSpace = cleaned.replace(/\s+/g, "");
  if (DAY_ALIASES[noSpace]) return DAY_ALIASES[noSpace];
  for (const key of Object.keys(DAY_ALIASES)) {
    if (key.replace(/\s+/g, "") === noSpace) return DAY_ALIASES[key];
  }
  return null;
}

export function toMinutes(t) {
  if (t == null) return null;
  const m = String(t).match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (Number.isNaN(h) || Number.isNaN(mm)) return null;
  return h * 60 + mm;
}

export function fmtMinutes(mins) {
  const h = Math.floor(mins / 60)
    .toString()
    .padStart(2, "0");
  const m = (mins % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

export function fmtDuration(mins) {
  if (mins <= 0) return "۰ دقیقه";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const parts = [];
  if (h > 0) parts.push(`${h} ساعت`);
  if (m > 0) parts.push(`${m} دقیقه`);
  return parts.join(" و ");
}

// Finds every "<day> از HH:MM تا HH:MM" occurrence inside a free-text string.
// Real export files spell this a dozen different ways (spacing, ZWNJ,
// Arabic ي), so we build the day alternation from DAY_ALIASES keys.
const DAY_PATTERN = Object.keys(DAY_ALIASES)
  .sort((a, b) => b.length - a.length)
  .map((d) => d.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");
const DAY_TIME_RE = new RegExp(
  `(${DAY_PATTERN})\\s*از\\s*(\\d{1,2}:\\d{2})\\s*تا\\s*(\\d{1,2}:\\d{2})`,
  "g"
);

export function extractDayTimeMatches(text) {
  if (!text) return [];
  const out = [];
  let m;
  DAY_TIME_RE.lastIndex = 0;
  while ((m = DAY_TIME_RE.exec(text)) !== null) {
    const day = canonicalDay(m[1]);
    if (day) out.push({ day, start: m[2], end: m[3], index: m.index, matchLength: m[0].length });
  }
  return out;
}

// Merges same-day fragments (a few real rows have the class time split into
// two glued "از..تا.." chunks from a PDF layout glitch) into one block per day
// spanning the earliest start to the latest end found for that day.
export function mergeDayTimeMatches(matches) {
  const byDay = {};
  matches.forEach((m) => {
    if (!byDay[m.day]) byDay[m.day] = { day: m.day, start: m.start, end: m.end };
    else {
      if (toMinutes(m.start) < toMinutes(byDay[m.day].start)) byDay[m.day].start = m.start;
      if (toMinutes(m.end) > toMinutes(byDay[m.day].end)) byDay[m.day].end = m.end;
    }
  });
  return Object.values(byDay);
}

export function overlaps(a, b) {
  if (a.day !== b.day) return false;
  const s1 = toMinutes(a.start),
    e1 = toMinutes(a.end);
  const s2 = toMinutes(b.start),
    e2 = toMinutes(b.end);
  if (s1 == null || e1 == null || s2 == null || e2 == null) return false;
  return s1 < e2 && s2 < e1;
}
