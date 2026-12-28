// Persian text normalization helpers.
// Real university export files mix Arabic-style (ي ك) and Persian-style (ی ک)
// letterforms, inconsistent spacing/ZWNJ, and Persian vs. English digits.
// normalizePersian() gives a canonical form so the same course/professor
// name compares equal regardless of which file it came from.

const DIGIT_MAP = {
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
};

export function toEnglishDigits(str) {
  if (!str) return str;
  return String(str).replace(/[۰-۹٠-٩]/g, (ch) => DIGIT_MAP[ch] ?? ch);
}

export function normalizePersian(str) {
  if (str == null) return "";
  let s = String(str);
  s = toEnglishDigits(s);
  // Arabic -> Persian letterforms
  s = s.replace(/ي/g, "ی").replace(/ك/g, "ک");
  s = s.replace(/ۀ/g, "ه").replace(/ة/g, "ه");
  // Remove ZWNJ (nim-fasele) and other invisible marks — treat as space
  s = s.replace(/[\u200c\u200b\u200e\u200f]/g, " ");
  // Remove diacritics/tatweel if present
  s = s.replace(/[\u064B-\u065F\u0640]/g, "");
  // Collapse whitespace
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

// A looser key used for grouping/deduping: lowercase-ish, strip punctuation,
// collapse spaces. Used when matching course names across different files
// where minor punctuation/spacing differs but it's clearly the same course.
export function looseKey(str) {
  let s = normalizePersian(str);
  s = s.replace(/[()\-–—_.،,:؛;"'«»]/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

// Levenshtein distance — used for the "did you mean" fuzzy suggestions.
export function levenshtein(a, b) {
  a = a || "";
  b = b || "";
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array(n + 1);
  const curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

// Similarity in [0,1], 1 = identical.
export function similarity(a, b) {
  const ka = looseKey(a);
  const kb = looseKey(b);
  if (!ka && !kb) return 1;
  const dist = levenshtein(ka, kb);
  const maxLen = Math.max(ka.length, kb.length, 1);
  return 1 - dist / maxLen;
}
