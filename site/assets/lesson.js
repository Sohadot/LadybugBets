// The comparison lesson. Shows one case at a time; keeps and sends nothing.
import { CASES, CHOICES } from './cases.js';
import { compareRecords } from './compare.js';
import { renderPair } from './ladybug.js';
import { FACTS, calculation, clock } from './written.js';

const $ = (id) => document.getElementById(id);
let current = 0;

function element(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  node.textContent = text;
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  return node;
}

function drawing(records, revealed) {
  const pair = (label, read) => ({ label, values: records.map(read) });
  return renderPair([
    pair('outcome', (r) => r.outcome.replace(' win', '')),
    pair('operator', (r) => r.operator.replace('Operator ', '')),
    pair('time', (r) => clock(r.observedAt)),
  ], revealed);
}

function answer(chosen) {
  const item = CASES[current];
  const result = compareRecords(...item.records);
  const label = CHOICES.find(([code]) => code === chosen)[1];
  document.querySelectorAll('#choices button').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.value === chosen));
    button.classList.toggle('answer', button.value === result.verdict);
  });
  $('response').textContent = chosen === result.verdict ? 'Yes, that is what the records show.' : `You chose \u201c${label}\u201d. The records show something else.`;
  $('answer-title').textContent = item.title;
  $('seen').textContent = item.seen;
  $('calculated').textContent = `${calculation(result)} ${item.note}`;
  $('unknown').textContent = item.unknown;
  $('rule').textContent = item.rule;
  $('source').textContent = item.source[0];
  $('source').href = item.source[1];
  $('pair').innerHTML = drawing(item.records, true);
  $('pair-key').textContent = 'The spots compare three facts only: outcome, operator and source time. Navy pairs match, white pairs differ, and a dashed spot was not given. Price and provider are in the table. Matching spots do not prove that the records are valid.';
  $('answer').hidden = false;
  $('answer-title').focus();
}

function show(index) {
  current = index;
  const { id, records } = CASES[index];
  $('case-title').textContent = `Case ${index + 1} of ${CASES.length}`;
  $('case-id').textContent = `Fictional record pair ${id}`;
  $('facts').replaceChildren(...FACTS.map(([name, read]) => {
    const row = document.createElement('tr');
    row.append(element('th', name, { scope: 'row' }), ...records.map((r) => element('td', read(r))));
    return row;
  }));
  $('choices').replaceChildren(...CHOICES.map(([code, label]) => {
    const button = element('button', label, { type: 'button', value: code, 'aria-pressed': 'false' });
    button.addEventListener('click', () => answer(code));
    return button;
  }));
  $('pair').innerHTML = drawing(records, false);
  $('pair-key').textContent = 'Each wing is one record. Its spots show three facts only: outcome, operator and source time.';
  $('answer').hidden = true;
  document.querySelectorAll('#cases a').forEach((link, i) => {
    if (i === index) link.setAttribute('aria-current', 'step');
    else link.removeAttribute('aria-current');
  });
  const last = index === CASES.length - 1;
  $('next').textContent = last ? 'Try your own prices in the Lab' : 'Next case';
  $('next').href = last ? '../probability/' : `#case-${index + 2}`;
}

function fromAddress() {
  const match = /^#case-([1-9])$/.exec(location.hash);
  return match && CASES[match[1] - 1] ? match[1] - 1 : 0;
}

window.addEventListener('hashchange', () => {
  if (!location.hash.startsWith('#case-')) return;
  show(fromAddress());
  $('case-title').focus();
});
show(fromAddress());
$('lesson').hidden = false;
