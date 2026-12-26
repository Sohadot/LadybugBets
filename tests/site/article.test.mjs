// Run: node --test tests/site/*.test.mjs   (Node standard library only)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bookSum, formatPercent, impliedProbability, normalizePower, normalizeProportional, parsePrice, toAmerican, toFractional } from '../../site/assets/odds.js';
import { renderBeliefs, renderKnowledge, renderLadybug, renderNotations, renderTally } from '../../site/assets/ladybug.js';

const read = (name) => readFileSync(new URL(`../../site/learn/${name}/index.html`, import.meta.url), 'utf8');
const plain = (html) => html.replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, '');
const page = read('more-than-100-percent');
const text = plain(page);
const calibration = read('one-outcome-and-calibration');
const knowing = read('aleatory-vs-epistemic-uncertainty');
const poll = read('price-is-not-a-poll');
const notations = read('decimal-fractional-american-odds');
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

test('the packet example matches the calculation', () => {
  const copy = plain(knowing);
  const whole = (p) => `${Math.round(p * 100)}%`;
  const packets = [{ weight: 0.5, green: 0.3 }, { weight: 0.5, green: 0.7 }];
  const predict = (list) => list.reduce((sum, { weight, green }) => sum + weight * green, 0);
  const before = predict(packets);
  const after = packets.map(({ weight, green }) => ({ weight: (weight * green) / before, green }));
  assert.ok(copy.includes(`0.5 × 30% + 0.5 × 70% = ${whole(before)}`));
  assert.ok(copy.includes(`0.5 × 0.7 ÷ 0.5 = ${whole(after[1].weight)}, and the 3-green packet falls to ${whole(after[0].weight)}`));
  assert.ok(copy.includes(`0.7 × 70% + 0.3 × 30% = ${whole(predict(after))}`));
  const rows = [...knowing.matchAll(/<tr><th scope="row">.*?<\/th>(.*?)<\/tr>/g)]
    .map((row) => [...row[1].matchAll(/>([^<]+)<\/td>/g)].map((cell) => cell[1]));
  const known = predict([{ weight: 1, green: 0.5 }]);
  assert.deepEqual(rows, [[whole(known), whole(before)], ['Its exact contents', 'Two possibilities, 50% each'],
    ['Not applicable', whole(after[1].weight)], [whole(known), whole(predict(after))]]);
});

test('the three knowledge panels are current and carry no numbers', () => {
  const panels = [...knowing.matchAll(/<svg.*?<\/svg>/gs)].map(([svg]) => svg);
  const states = ['known', 'unknown', 'improved'];
  assert.equal(panels.length, states.length);
  panels.forEach((svg, i) => {
    assert.equal(svg, renderKnowledge(states[i], svg.match(/aria-label="([^"]+)"/)[1]));
    assert.deepEqual([...svg.matchAll(/<text[^>]*>([^<]+)</g)].map((label) => label[1]), ['Composition', 'Next draw']);
  });
  assert.match(plain(knowing), /it does not mean a failed outcome/);
});

// The toy market: a "yes" buyer gets budget / p contracts, a "no" buyer budget / (1 - p).
function clearingPrices(beliefs, budgets) {
  const prices = [];
  for (let i = 1; i < 1000; i += 1) {
    const p = i / 1000;
    if (beliefs.includes(p)) continue;
    let yes = 0;
    let no = 0;
    beliefs.forEach((belief, j) => { if (belief > p) yes += budgets[j] / p; else no += budgets[j] / (1 - p); });
    if (Math.abs(yes - no) < 1e-9) prices.push(p);
  }
  return prices;
}
const toyMarket = (beliefs, budgets = [1, 1, 1, 1, 1]) => ({
  beliefs,
  average: beliefs.reduce((a, b) => a + b, 0) / beliefs.length,
  middle: [...beliefs].sort((a, b) => a - b)[2],
  poll: beliefs.filter((belief) => belief > 0.5).length / beliefs.length,
  prices: clearingPrices(beliefs, budgets),
});

test('the toy market table matches the calculation', () => {
  const whole = (p) => `${Math.round(p * 100)}%`;
  const versions = [toyMarket([0.1, 0.2, 0.3, 0.8, 0.9]), toyMarket([0.1, 0.2, 0.35, 0.8, 0.9]),
    toyMarket([0.1, 0.2, 0.3, 0.8, 0.9], [1, 1, 1, 1, 2])];
  versions.forEach(({ prices }) => assert.equal(prices.length, 1));
  const rows = [...poll.matchAll(/<tr><th scope="row">.*?<\/th>(.*?)<\/tr>/g)]
    .map((row) => [...row[1].matchAll(/>([^<]+)<\/td>/g)].map((cell) => cell[1]));
  assert.deepEqual(rows, versions.map(({ beliefs, average, middle, poll: yes, prices }) =>
    [beliefs.map((b) => Math.round(b * 100)).join(', '), whole(average), whole(middle), whole(yes), whole(prices[0])]));
});

test('the belief drawing is current and matches the baseline', () => {
  const [svg] = poll.match(/<svg.*?<\/svg>/s);
  const { beliefs, average, middle, prices } = toyMarket([0.1, 0.2, 0.3, 0.8, 0.9]);
  assert.equal(svg, renderBeliefs(beliefs, { middle, price: prices[0], average: Number(average.toFixed(2)) }, svg.match(/aria-label="([^"]+)"/)[1]));
  const labels = [...svg.matchAll(/<text[^>]*>([^<]+)</g)].map((label) => label[1]);
  assert.deepEqual(labels, ['0%', '100%', '10%', '20%', '80%', '90%', 'Middle belief', '30%', 'Toy price', '40%', 'Average', '46%']);
});

const decimalOf = (quote) => parsePrice(quote).decimal;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('the notation tables match the calculation', () => {
  const [settled, formulas] = [...notations.matchAll(/<tbody>(.*?)<\/tbody>/gs)]
    .map(([, table]) => table.trim().split('\n').map((row) => [...row.matchAll(/>([^<]+)<\/t[hd]>/g)].map((cell) => cell[1])));
  assert.equal(settled.length, 2);
  for (const [decimal, fractional, american, total, profit] of settled) {
    near(decimalOf(fractional), decimalOf(decimal));
    near(decimalOf(american), decimalOf(decimal));
    near(Number(total), 10 * decimalOf(decimal));
    near(Number(profit), Number(total) - 10);
  }
  assert.deepEqual(formulas.map((row) => row[2]), ['1 / 2.50 = 40%', '2 / (3 + 2) = 40%', '100 / 250 = 40%', '200 / 300 = 66.7%']);
  ['2.50', '3/2', '+150'].forEach((quote) => near(impliedProbability(decimalOf(quote)), 0.4));
  assert.equal(formatPercent(impliedProbability(decimalOf('−200'))), '66.7%');
});

test('the exact and close conversions match the calculation and the Lab', () => {
  const copy = plain(notations);
  const same = [['2.10', '11/10', '+110'], ['−300', '1/3', '4/3 as decimal'], ['−110', '10/11'], ['2.00', '1/1', '+100', '−100'], ['3.50', '5/2'], ['5.00', '4/1'], ['1.25', '1/4']];
  same.forEach(([first, ...rest]) => rest.forEach((quote) =>
    near(quote === '4/3 as decimal' ? 4 / 3 : decimalOf(quote), decimalOf(first))));
  const shown = (quote, digits) => `${(100 * impliedProbability(decimalOf(quote))).toFixed(digits)}%`;
  assert.deepEqual([shown('1.33', 2), shown('−110', 3), shown('1.91', 3)], ['75.19%', '52.381%', '52.356%']);
  ['75.19%', '52.381%', '52.356%', '47.619…%', '0.025 percentage points'].forEach((figure) => assert.ok(copy.includes(figure), figure));
  assert.equal((100 * (impliedProbability(decimalOf('−110')) - impliedProbability(1.91))).toFixed(3), '0.025');
  assert.deepEqual(toAmerican(1.33), { text: '−303', exact: false });
  assert.deepEqual(['−300', '1.33', '−110', '1.91'].map((quote) => formatPercent(impliedProbability(decimalOf(quote)))), ['75.0%', '75.2%', '52.4%', '52.4%']);
  assert.equal(toFractional(decimalOf('−300')).text, '1/3');
});

test('the one-quote drawing is current', () => {
  const [svg] = notations.match(/<svg.*?<\/svg>/s);
  assert.equal(svg, renderNotations(['2.50', '3/2', '+150'], 0.4, svg.match(/aria-label="([^"]+)"/)[1]));
  assert.deepEqual([...svg.matchAll(/<text[^>]*>([^<]+)</g)].map((label) => label[1]), ['2.50', '3/2', '+150', '40%']);
  assert.doesNotMatch(svg, /ring-over/);
});

test('the Lab and the notation article state break-even in the same words', () => {
  const lab = readFileSync(new URL('../../site/probability/index.html', import.meta.url), 'utf8');
  const [sentence] = plain(notations).match(/At a fixed price, implied probability is also the break-even rate:[^.]+\./);
  assert.ok(plain(lab).includes(sentence));
});

test('no drafting notes reached the public copy', () => {
  for (const copy of [text, plain(calibration), plain(knowing), plain(poll), plain(notations)]) assert.doesNotMatch(copy, /draft|private|Duet|\bGM\b|\bDot\b|not published/i);
});
