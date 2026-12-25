// Run: node --test tests/site/*.test.mjs   (Node standard library only)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bookSum, impliedProbability, normalizePower, normalizeProportional } from '../../site/assets/odds.js';
import { renderLadybug, renderTally } from '../../site/assets/ladybug.js';

const read = (name) => readFileSync(new URL(`../../site/learn/${name}/index.html`, import.meta.url), 'utf8');
const plain = (html) => html.replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, '');
const page = read('more-than-100-percent');
const text = plain(page);
const calibration = read('one-outcome-and-calibration');
const percent = (p) => `${(p * 100).toFixed(2)}%`;
const implied = (...prices) => prices.map(impliedProbability);

// Shin's method is used only to check the article. The Lab does not offer it.
function shin(raw) {
  const total = bookSum(raw);
  const at = (z) => raw.map((p) => (Math.sqrt(z * z + (4 * (1 - z) * p * p) / total) - z) / (2 * (1 - z)));
  let [low, high] = [0, 0.5];
  for (let i = 0; i < 100; i += 1) {
    const z = (low + high) / 2;
    if (bookSum(at(z)) > 1) low = z; else high = z;
  }
  return at(low);
}

test('the method table matches the calculation', () => {
  const raw = implied(2.1, 3.4, 3.6);
  const columns = [raw, normalizeProportional(raw), normalizePower(raw), shin(raw)];
  const rows = [...page.matchAll(/<tr><th scope="row">Outcome [ABC]<\/th>(.*?)<\/tr>/g)]
    .map((row) => [...row[1].matchAll(/>([\d.]+%)</g)].map((cell) => cell[1]));
  assert.deepEqual(rows, raw.map((_, i) => columns.map((column) => percent(column[i]))));
  columns.slice(1).forEach((column) => assert.ok(Math.abs(bookSum(column) - 1) < 1e-9));
  assert.equal(percent(bookSum(raw)), '104.81%');
  assert.equal((Math.log(normalizePower(raw)[0]) / Math.log(raw[0])).toFixed(3), '1.046');
});

test('the worked examples match the calculation', () => {
  const even = implied(1.9, 1.9);
  for (const method of [normalizeProportional, normalizePower, shin]) method(even).forEach((p) => assert.equal(percent(p), '50.00%'));
  const uneven = implied(1.25, 4);
  const check = implied(1.5, 2.6);
  const figures = [even[0], bookSum(even), ...normalizeProportional(uneven), ...normalizePower(uneven), ...shin(uneven),
    ...check, bookSum(check), normalizeProportional(check)[0]].map(percent);
  figures.forEach((figure) => assert.ok(text.includes(figure), figure));
  assert.equal(percent(bookSum(uneven)), '105.00%');
  assert.ok(normalizePower(uneven)[0] - normalizeProportional(uneven)[0] > 0.02);
});

test('the drawing is current', () => {
  const outcomes = [['A', 2.1], ['B', 3.4], ['C', 3.6]].map(([name, price]) => ({ name, probability: 1 / price }));
  assert.ok(page.includes(renderLadybug(outcomes, 'Ladybug with one spot per outcome')));
});

test('the Brier scores in the calibration article match the calculation', () => {
  const group = (p, happened, total) => Array.from({ length: total }, (_, i) => (p - (i < happened ? 1 : 0)) ** 2);
  const score = (...groups) => { const all = groups.flat(); return all.reduce((a, b) => a + b, 0) / all.length; };
  const copy = plain(calibration);
  const stated = [
    [score(group(0.7, 0, 1)), '(0.7 − 0)² = 0.49'],
    [score(group(0.5, 0, 1)), '(0.5 − 0)² = 0.25'],
    [score(group(0.7, 7, 10)), '(7 × 0.3² + 3 × 0.7²) ÷ 10 = 0.21'],
    [score(group(0.5, 7, 10)), 'who says 50% every time, scores 0.25'],
    [score(group(0.5, 10, 20)), 'matches its frequency. Brier score 0.25'],
    [score(group(0.8, 8, 10), group(0.2, 2, 10)), 'separate the events much better. Brier score 0.16'],
    [score(group(0.95, 8, 10), group(0.05, 2, 10)), 'Brier score about 0.18'],
    [score(group(0.9, 0, 1)), '(0.9 − 0)² = 0.81'],
  ];
  for (const [value, sentence] of stated) {
    assert.ok(copy.includes(sentence), sentence);
    assert.equal(value.toFixed(2), sentence.slice(-4));
  }
});

test('the ten-event drawing is current and shows seven of ten', () => {
  const events = [1, 1, 1, 0, 1, 1, 0, 1, 1, 0].map(Boolean);
  assert.equal(events.filter(Boolean).length, 7);
  assert.ok(plain(calibration).includes('One open spot alone does not contradict a 70% forecast; across all ten spots, seven events happened.'));
  assert.ok(calibration.includes(renderTally(events, 'Ladybug with ten spots, one per event: seven filled for the events that happened, three open for those that did not')));
});

test('no drafting notes reached the public copy', () => {
  for (const copy of [text, plain(calibration)]) assert.doesNotMatch(copy, /draft|private|Duet|\bGM\b|\bDot\b|not published/i);
});
