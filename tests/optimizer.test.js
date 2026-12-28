import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Papa from 'papaparse';
import { runOptimization } from '../src/lib/optimizer.js';
import { buildColumnMap, findHeaderRowIndex, rowsToSections } from '../src/lib/parseTabular.js';
import { canonicalDay, overlaps } from '../src/lib/timeUtils.js';

const rows = Papa.parse(readFileSync(new URL('../examples/courses.csv', import.meta.url), 'utf8'),
  { skipEmptyLines: true }).data;
const header = findHeaderRowIndex(rows);
const sections = rowsToSections(rows, header, buildColumnMap(rows[header]), 'example');
const courses = ['101', '102'].map(id => ({
  id, name: id, sections: sections.filter(s => s.courseCode === id)
}));
test('Persian CSV headers and weekday variants', () => {
  assert.equal(sections.length, 4);
  assert.equal(canonicalDay('يك شنبه'), 'یکشنبه');
});
test('a class may start at the moment another ends', () => {
  assert.equal(overlaps(sections[0], sections[3]), false);
  assert.equal(overlaps(sections[0], sections[2]), true);
});
test('three valid schedules, with one compact day ranked first', () => {
  const result = runOptimization(courses, {});
  assert.equal(result.validCount, 3);
  assert.equal(result.options[0].metrics.universityDays, 1);
  assert.equal(result.options[0].metrics.totalGap, 0);
});
test('day limit also constrains the displayed count', () => {
  const result = runOptimization(courses, {maxDays: 1});
  assert.equal(result.validCount, 1);
  assert.equal(result.options.length, 1);
});
test('incompatible pair is named in the diagnostic', () => {
  const result = runOptimization(courses.map(c => ({...c, sections: c.sections.slice(0,1)})), {});
  assert.equal(result.success, false);
  assert.match(result.reasons[0], /101.*102/);
});
test('empty catalogs cannot yield an empty winning schedule', () => {
  assert.equal(runOptimization([], {}).success, false);
});
test('keep only the best 15 results without losing the total', () => {
  const many = Array.from({length: 21}, (_,i) => ({...sections[0], code:i}));
  const result = runOptimization([{id:1, sections: many}], {});
  assert.equal(result.options.length, 15);
  assert.equal(result.validCount, 21);
});
