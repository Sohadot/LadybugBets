// Run: node --test tests/site/odds.test.mjs   (Node standard library only)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as odds from '../../site/assets/odds.js';
import { encodeReading, decodeReading } from '../../site/assets/share.js';
import { layoutSpots, renderLadybug } from '../../site/assets/ladybug.js';

const near = (actual, expected, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} is not close to ${expected}`);
const implied = (text) => odds.impliedProbability(odds.parsePrice(text).decimal);
const market = [2.1, 3.4, 3.6].map(odds.impliedProbability);

test('matches the worked examples in docs/METHODOLOGY.md', () => {
  near(implied('2.50'), 0.4);
  near(implied('+150'), 0.4);
  near(implied('-200'), 2 / 3);
  near(implied('3/2'), 0.4);
});

test('reads the format from the notation', () => {
  assert.equal(odds.parsePrice('2,10').decimal, 2.1);
  assert.equal(odds.parsePrice(' 11 / 10 ').format, 'fractional');
  assert.equal(odds.parsePrice('\u2212110').format, 'American');
  assert.equal(odds.parsePrice('Evens').decimal, 2);
  assert.equal(odds.parsePrice('150').format, 'decimal');
});

test('refuses values that are not prices', () => {
  for (const bad of ['', '1', '0.5', '0', '-50', '+99', '5/0', '0/5', '1/2/3', 'abc', '1e5', '2.1.0', '+', '/', '.', '<b>']) {
    assert.equal(odds.parsePrice(bad).ok, false, bad);
  }
});

test('converts between formats and flags rounding', () => {
  assert.deepEqual(odds.toFractional(2.1), { text: '11/10', exact: true });
  assert.deepEqual(odds.toAmerican(2), { text: '+100', exact: true });
  assert.deepEqual(odds.toAmerican(1.5), { text: '\u2212200', exact: true });
  assert.equal(odds.toAmerican(1.91).exact, false);
  assert.equal(odds.toFractional(1.0001 + 1 / 3).exact, false);
  assert.equal(odds.toFractional(1.001).text, '1/1000');
  assert.equal(odds.formatPercent(1 / 10000), '<0.1%');
});

test('both normalization methods sum to one, and differ as described', () => {
  near(odds.bookSum(market), 1.0481, 1e-4);
  const proportional = odds.normalizeProportional(market);
  const power = odds.normalizePower(market);
  near(odds.bookSum(proportional), 1);
  near(odds.bookSum(power), 1);
  assert.ok(power[0] > proportional[0] && power[2] < proportional[2]);
});

test('refuses prices outside the supported range in every format', () => {
  for (const bad of ['1.000000000001', '1.0009', '10001', '1/999999', '1/99999999', '0.000001/999999', '999999/0.0001', '-9999999', '+9999999']) {
    assert.equal(odds.parsePrice(bad).ok, false, bad);
  }
  for (const good of ['1.001', '10000', '1/1000', '-100000', '+999900']) {
    assert.equal(odds.parsePrice(good).ok, true, good);
  }
});

test('normalizes at the limits of the range, and withholds rather than return a bad sum', () => {
  const low = 1 / odds.MIN_DECIMAL;
  const high = 1 / odds.MAX_DECIMAL;
  for (const set of [[low, low], Array(8).fill(low), [low, high], [low, low, high]]) {
    near(odds.bookSum(odds.normalizePower(set)), 1);
    near(odds.bookSum(odds.normalizeProportional(set)), 1);
  }
  const extreme = 1 / 1.000000000001;
  assert.equal(odds.normalizePower([extreme, extreme]), null);
  assert.equal(odds.normalizePower([1, 1]), null);
  assert.equal(odds.normalizeProportional([Infinity, 0.5]), null);
});

test('an incomplete market cannot be shared', () => {
  const full = [{ name: 'Home', price: '2.10' }, { name: '', price: '11/10' }, { name: 'A&B', price: '+260' }];
  assert.deepEqual(decodeReading(encodeReading(full)), { status: 'ok', rows: full });
  for (const price of ['', 'abc', '1']) {
    assert.equal(encodeReading([...full, { name: 'X', price }]), null);
  }
  assert.equal(encodeReading([]), null);
});

test('a shared link is opened whole or refused, never trimmed', () => {
  assert.equal(decodeReading('').status, 'none');
  assert.equal(decodeReading(`#${'n=&p=9&'.repeat(9)}`).status, 'refused');
  assert.equal(decodeReading('#n=a&p=2&p=3').status, 'refused');
  assert.equal(decodeReading('#n=a&p=2.0000000000000001').status, 'refused');
  assert.equal(decodeReading('#n=a&p=2&n=b&p=').rows.length, 2);
});

test('spots keep area proportional to probability, inside the shell, without overlap', () => {
  for (const prices of [[2.1, 3.4, 3.6], [1.91, 1.91], [1.05, 11], [4, 5, 6, 7, 8, 9, 10, 12], [1.2, 6, 15]]) {
    const probabilities = prices.map(odds.impliedProbability);
    const spots = layoutSpots(probabilities);
    spots.forEach((s, i) => {
      near(s.r ** 2 / spots[0].r ** 2, probabilities[i] / probabilities[0]);
      assert.ok(Math.hypot(s.x, s.y - 18) + s.r <= 168, 'outside the shell');
      spots.slice(i + 1).forEach((o) =>
        assert.ok(Math.hypot(s.x - o.x, s.y - o.y) >= s.r + o.r - 1, `overlap in ${prices}`));
    });
  }
});

test('names cannot inject markup into the drawing', () => {
  const svg = renderLadybug([{ name: '<i>&"', probability: 0.9 }], '"><script>');
  assert.ok(!svg.includes('<i>') && !svg.includes('<script>'));
});

test('the landing page carries the current drawing', () => {
  const page = readFileSync(new URL('../../site/index.html', import.meta.url), 'utf8');
  const title = /<svg[^>]*aria-label="([^"]+)"/.exec(page)[1];
  const names = ['Home', 'Draw', 'Away'];
  assert.ok(page.includes(renderLadybug(market.map((probability, i) => ({ name: names[i], probability })), title)));
});
