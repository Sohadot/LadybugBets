// Probability Lab interface. Runs entirely in the browser; stores and sends nothing.
import {
  parsePrice, impliedProbability, bookSum, normalizeProportional, normalizePower,
  toAmerican, toFractional, formatPercent,
} from './odds.js';
import { renderLadybug } from './ladybug.js';

const MAX_OUTCOMES = 8;
const EXAMPLE = [
  { name: 'Home', price: '2.10' },
  { name: 'Draw', price: '3.40' },
  { name: 'Away', price: '3.60' },
];

const $ = (id) => document.getElementById(id);
const rows = $('rows');
const template = $('row-template');
let isExample = false;

function addRow({ name = '', price = '' } = {}) {
  if (rows.children.length >= MAX_OUTCOMES) return null;
  const row = template.content.firstElementChild.cloneNode(true);
  row.querySelector('.name').value = name;
  row.querySelector('.price').value = price;
  row.querySelector('.remove').addEventListener('click', () => {
    const next = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    isExample = false;
    update();
    (next ? next.querySelector('.price') : $('add')).focus();
  });
  rows.append(row);
  return row;
}

function setRows(list, example = false) {
  rows.replaceChildren();
  list.forEach(addRow);
  isExample = example;
  update();
}

const readRows = () => [...rows.children].map((row, i) => ({
  row,
  name: row.querySelector('.name').value.trim() || `Outcome ${i + 1}`,
  typedName: row.querySelector('.name').value.trim(),
  raw: row.querySelector('.price').value.trim(),
  parsed: parsePrice(row.querySelector('.price').value),
}));

function cell(label, text, tag = 'td') {
  const element = document.createElement(tag);
  if (tag === 'th') element.scope = 'row';
  else element.dataset.label = label;
  element.textContent = text;
  return element;
}

function describeSum(sum, count, skipped) {
  const total = formatPercent(sum);
  if (skipped > 0) {
    return ['The market is incomplete', `${skipped === 1 ? 'One price is' : `${skipped} prices are`} missing or unreadable, so the sum and the margin are withheld until every outcome has a price.`];
  }
  if (count === 1) {
    return [`This price implies ${total}`, 'That is also its break-even probability. Add the market\u2019s other outcomes to see how much margin the prices carry.'];
  }
  const points = Math.abs((sum - 1) * 100).toFixed(1);
  if (points === '0.0') {
    return [`These prices add up to ${total}`, 'There is no measurable margin in them, if the outcomes listed are the whole market.'];
  }
  if (sum > 1) {
    return [`These prices add up to ${total}`, `The ${points} points above 100% are the overround: margin built into the prices. It is not a measure of what an operator actually earns.`];
  }
  return [`These prices add up to only ${total}`, `They fall ${points} points short of 100%. Check for a missing outcome, a mistyped price, or prices taken from different places or times. A shortfall on screen is not a guaranteed opportunity.`];
}

function update() {
  const entries = readRows();
  entries.forEach(({ row, name, parsed }, i) => {
    const note = row.querySelector('.note');
    const input = row.querySelector('.price');
    const bad = !parsed.ok && parsed.reason !== 'empty';
    note.id = `note-${i}`;
    input.setAttribute('aria-describedby', note.id);
    input.setAttribute('aria-label', `Price for ${name}`);
    input.setAttribute('aria-invalid', String(bad));
    row.querySelector('.name').setAttribute('aria-label', `Name of outcome ${i + 1}`);
    row.querySelector('.remove').setAttribute('aria-label', `Remove ${name}`);
    note.classList.toggle('bad', bad);
    note.textContent = parsed.ok ? `Read as ${parsed.format}` : bad ? parsed.reason : '';
  });

  const valid = entries.filter((e) => e.parsed.ok);
  const skipped = entries.length - valid.length;
  const probabilities = valid.map((e) => impliedProbability(e.parsed.decimal));
  const sum = bookSum(probabilities);
  const hasMargin = skipped === 0 && valid.length > 1 && sum > 1;
  const proportional = hasMargin ? normalizeProportional(probabilities) : null;
  const power = hasMargin ? normalizePower(probabilities) : null;

  $('add').disabled = rows.children.length >= MAX_OUTCOMES;
  $('example-note').hidden = !isExample;
  $('results').hidden = valid.length === 0;
  $('methods').hidden = !hasMargin;
  $('share').disabled = valid.length === 0;

  const outcomes = valid.map((e, i) => ({ name: e.name, probability: probabilities[i] }));
  const summary = outcomes.map((o) => `${o.name} ${formatPercent(o.probability)}`).join(', ');
  // renderLadybug escapes every name before it reaches the markup.
  $('ladybug').innerHTML = renderLadybug(outcomes, valid.length ? `Ladybug with one spot per outcome: ${summary}` : 'Ladybug without spots: no price entered yet');

  const [headline, detail] = valid.length ? describeSum(sum, valid.length, skipped) : ['No spots yet', 'Enter a price and the first one appears.'];
  $('sum-headline').textContent = headline;
  $('sum-detail').textContent = detail;

  $('formats').replaceChildren(...valid.map((e, i) => {
    const { decimal, format } = e.parsed;
    const fractional = toFractional(decimal);
    const american = toAmerican(decimal);
    const approx = (value) => (value.exact ? value.text : `\u2248 ${value.text}`);
    const decimalText = String(Number(decimal.toFixed(3)));
    const decimalExact = Math.abs(Number(decimalText) - decimal) < 1e-9;
    const tr = document.createElement('tr');
    tr.append(
      cell('', e.name, 'th'),
      cell('Decimal', format === 'decimal' ? e.raw : `${decimalExact ? '' : '\u2248 '}${decimalText}`),
      cell('Fractional', format === 'fractional' ? e.raw : approx(fractional)),
      cell('American', format === 'American' ? e.raw : approx(american)),
      cell('Implied / break-even', formatPercent(probabilities[i])),
    );
    return tr;
  }));

  if (hasMargin) {
    $('method-rows').replaceChildren(...valid.map((e, i) => {
      const tr = document.createElement('tr');
      tr.append(
        cell('', e.name, 'th'),
        cell('As priced', formatPercent(probabilities[i])),
        cell('Proportional', formatPercent(proportional[i])),
        cell('Power', formatPercent(power[i])),
      );
      return tr;
    }));
    const gap = Math.max(...proportional.map((p, i) => Math.abs(p - power[i]))) * 100;
    $('method-gap').textContent = gap < 0.05
      ? 'Here both methods agree to one decimal place.'
      : `Here the two methods differ by up to ${gap.toFixed(1)} points. The prices are the same; only the assumption changed.`;
  }
}

// A reading can be shared as a link. It lives after the # and is never sent to a server.
function toHash() {
  const params = new URLSearchParams();
  readRows().filter((e) => e.parsed.ok).forEach((e) => {
    params.append('n', e.typedName);
    params.append('p', e.raw);
  });
  return `#${params}`;
}

function fromHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const names = params.getAll('n');
  return params.getAll('p').slice(0, MAX_OUTCOMES).map((price, i) => ({
    name: (names[i] || '').slice(0, 24),
    price: price.slice(0, 14),
  }));
}

function load() {
  const shared = fromHash();
  if (shared.length) setRows(shared);
  else setRows(EXAMPLE, true);
}

rows.addEventListener('input', () => { isExample = false; update(); });
$('add').addEventListener('click', () => {
  const row = addRow();
  isExample = false;
  update();
  if (row) row.querySelector('.name').focus();
});
$('clear').addEventListener('click', () => {
  setRows([{}, {}]);
  rows.querySelector('.name').focus();
});
$('share').addEventListener('click', async () => {
  history.replaceState(null, '', toHash());
  try {
    await navigator.clipboard.writeText(location.href);
    $('share-status').textContent = 'Link copied.';
  } catch {
    $('share-status').textContent = 'The link is in your address bar.';
  }
});
window.addEventListener('hashchange', load);
load();
$('lab').hidden = false;
