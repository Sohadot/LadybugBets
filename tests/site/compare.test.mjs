// Run: node --test tests/site/*.test.mjs   (Node standard library only)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CASES, CHOICES } from '../../site/assets/cases.js';
import { compareRecords } from '../../site/assets/compare.js';
import { renderPair } from '../../site/assets/ladybug.js';
import { renderWrittenCases } from '../../site/assets/written.js';

const [first, later] = CASES[0].records;
const verdict = (a, b) => compareRecords(a, b).verdict;
const change = (values) => ({ ...later, ...values });

test('the five cases reach the five answers, in either order', () => {
  const expected = ['MOVEMENT', 'TWO_OPERATORS', 'ONE_OPERATOR_TWICE', 'NO_SOURCE_TIME', 'CONFLICT'];
  assert.deepEqual(CASES.map((c) => verdict(...c.records)), expected);
  assert.deepEqual(CASES.map((c) => verdict(...[...c.records].reverse())), expected);
  assert.deepEqual(CHOICES.map(([code]) => code), expected);
  CASES.forEach((c, i) => assert.equal(c.title, `${CHOICES[i][1]}.`));
});

test('the arithmetic stated in the lesson holds', () => {
  const rounded = CASES.map((c) => compareRecords(...c.records).implied.map((p) => (p * 100).toFixed(2)));
  assert.deepEqual(rounded, [['47.62', '47.17'], ['47.62', '48.78'], ['47.17', '47.39'], ['47.62', '46.73'], ['47.62', '39.22']]);
  assert.deepEqual(CASES.map((c) => compareRecords(...c.records).gapSeconds), [30, 1, 0, null, 0]);
  assert.deepEqual(compareRecords(later, first).order, [1, 0]);
});

test('a different event, market or outcome is never compared', () => {
  for (const key of ['event', 'market', 'outcome']) assert.equal(verdict(first, change({ [key]: 'other' })), 'DIFFERENT_QUESTION');
});

test('missing or unresolved facts fail closed', () => {
  for (const key of ['event', 'market', 'outcome', 'operator', 'provider']) assert.equal(verdict(first, change({ [key]: null })), 'NOT_USABLE');
  assert.equal(verdict(first, change({ price: 'abc' })), 'NOT_USABLE');
  assert.equal(verdict(first, change({ state: 'QUARANTINED' })), 'NOT_USABLE');
  assert.equal(verdict(first, change({ state: 'REJECTED' })), 'NOT_USABLE');
});

test('arrival time never stands in for source time', () => {
  for (const observedAt of [null, undefined, '', '14:59:00', '2027-03-14T14:59:00', '2027-13-45T99:99:99Z',
    '2027-02-30T14:59:00Z', '2027-02-29T14:59:00Z', '2027-04-31T14:59:00Z', '2027-03-13T24:00:00Z', '2027-03-14T14:59:00+25:00']) {
    const result = compareRecords(first, change({ observedAt }));
    assert.equal(result.verdict, 'NO_SOURCE_TIME');
    assert.equal(result.gapSeconds, null);
  }
});

test('real calendar dates and offsets are accepted', () => {
  const leap = change({ observedAt: '2028-02-29T14:59:00Z' });
  assert.equal(verdict(first, leap), 'MOVEMENT');
  assert.equal(compareRecords(first, change({ observedAt: '2027-03-15T00:59:00+10:00' })).gapSeconds, 30);
});

test('different providers or names do not make different operators', () => {
  assert.equal(verdict(first, change({ reportedAs: 'Another name' })), 'MOVEMENT');
  assert.equal(verdict(first, change({ provider: 'Provider B' })), 'ONE_OPERATOR_TWICE'); // lesson policy
});

test('conflicts block every other reading, flagged or not', () => {
  assert.equal(verdict(first, change({ conflict: true, state: 'QUARANTINED' })), 'CONFLICT');
  assert.equal(verdict(first, change({ observedAt: first.observedAt })), 'CONFLICT');
  assert.equal(verdict(first, change({ observedAt: '2027-03-14T15:58:30+01:00' })), 'CONFLICT');
});

test('an unchanged price is not a movement', () => {
  assert.equal(verdict(first, change({ price: '2.1' })), 'UNCHANGED');
});

test('rule links point to headings that exist', () => {
  for (const { source: [, url] } of CASES) {
    const [, file, anchor] = /docs\/([A-Z_]+\.md)#(.+)$/.exec(url);
    const headings = readFileSync(new URL(`../../docs/${file}`, import.meta.url), 'utf8').match(/^#+ .+$/gm)
      .map((h) => h.replace(/^#+ /, '').toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s/g, '-'));
    assert.ok(headings.includes(anchor), url);
  }
});

test('the page holds the written cases, word for word', () => {
  const page = readFileSync(new URL('../../site/compare/index.html', import.meta.url), 'utf8');
  assert.ok(page.includes(renderWrittenCases()));
});

test('the drawing describes itself and escapes text', () => {
  const svg = renderPair([{ label: 'time', values: ['<b>', null] }, { label: 'operator', values: ['A', 'B'] }], true);
  assert.ok(svg.includes('operator A and B (different)') && svg.includes('not given (missing)') && !svg.includes('<b>'));
});
