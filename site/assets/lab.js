// Probability Lab interface. Calculations run in the browser. The page makes no
// data requests and keeps no storage; a shared link contains the entered values.
import {
  parsePrice, impliedProbability, bookSum, normalizeProportional, normalizePower,
  toAmerican, toFractional, formatPercent,
} from './odds.js';
import { renderLadybug } from './ladybug.js';
import { MAX_OUTCOMES, encodeReading, decodeReading } from './share.js';

const EXAMPLE = [
  { name: 'Home', price: '2.10' },
  { name: 'Draw', price: '3.40' },
  { name: 'Away', price: '3.60' },
];

const $ = (id) => document.getElementById(id);
const rows = $('rows');
const template = $('row-template');
const ORIGINS = {
  example: 'These are example prices, not a real market. Type over them.',
  shared: 'Opened from a shared link. Someone entered these prices; LadybugBets has not verified them.',
  refused: 'That link could not be opened in full, so nothing from it is shown. These are example prices.',
};
let origin = '';

function addRow({ name = '', price = '' } = {}) {
  if (rows.children.length >= MAX_OUTCOMES) return null;
  const row = template.content.firstElementChild.cloneNode(true);
  row.querySelector('.name').value = name;
  row.querySelector('.price').value = price;
  row.querySelector('.remove').addEventListener('click', () => {
    const next = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    origin = '';
    update();
    (next ? next.querySelector('.price') : $('add')).focus();
  });
  rows.append(row);
  return row;
}

function setRows(list, from = '') {
  rows.replaceChildren();
  list.forEach(addRow);
  origin = from;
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
    return ['The market is incomplete', `${skipped === 1 ? 'One price is' : `${skipped} prices are`} missing or unreadable, so the sum and the overround are withheld until every outcome has a price.`];
  }
  if (count === 1) {
    return [`This price implies ${total}`, 'That is also its break-even probability. Add the market\u2019s other outcomes to see the overround.'];
  }
  const points = Math.abs((sum - 1) * 100).toFixed(1);
  if (points === '0.0') {
    return [`These prices add up to ${total}`, 'If they form one complete market, they show no measurable overround.'];
  }
  if (sum > 1) {
    return [`These prices add up to ${total}`, `If they form one complete market, the ${points} points above 100% are the overround. It describes the quoted prices, not what an operator actually earns.`];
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
  const hasOverround = skipped === 0 && valid.length > 1 && sum > 1;
  const proportional = hasOverround ? normalizeProportional(probabilities) : null;
  const power = hasOverround ? normalizePower(probabilities) : null;

  $('add').disabled = rows.children.length >= MAX_OUTCOMES;
  $('origin-note').textContent = ORIGINS[origin] || '';
  $('results').hidden = valid.length === 0;
  $('methods').hidden = !hasOverround;
  const complete = valid.length > 0 && skipped === 0;
  $('share').disabled = !complete;
  $('share-status').textContent = complete ? '' : 'To share, give every outcome a valid price or remove it.';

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

  if (hasOverround) {
    $('method-rows').replaceChildren(...valid.map((e, i) => {
      const tr = document.createElement('tr');
      tr.append(
        cell('', e.name, 'th'),
        cell('As priced', formatPercent(probabilities[i])),
        cell('Proportional', proportional ? formatPercent(proportional[i]) : 'Withheld'),
        cell('Power', power ? formatPercent(power[i]) : 'Withheld'),
      );
      return tr;
    }));
    const gap = proportional && power ? Math.max(...proportional.map((p, i) => Math.abs(p - power[i]))) * 100 : null;
    $('method-gap').textContent = gap === null
      ? 'A result that does not total 100% is withheld.'
      : gap < 0.05 ? 'Here both methods agree to one decimal place.'
      : `Here the two methods differ by up to ${gap.toFixed(1)} points. The prices are the same; only the assumption changed.`;
  }
}

// A shared reading lives in the link fragment and contains the names and prices as entered.
function load() {
  const { status, rows: shared } = decodeReading(location.hash);
  if (status === 'ok') setRows(shared, 'shared');
  else setRows(EXAMPLE, status === 'refused' ? 'refused' : 'example');
}

rows.addEventListener('input', () => { origin = ''; update(); });
$('add').addEventListener('click', () => {
  const row = addRow();
  origin = '';
  update();
  if (row) row.querySelector('.name').focus();
});
$('clear').addEventListener('click', () => {
  setRows([{}, {}]);
  rows.querySelector('.name').focus();
});
$('share').addEventListener('click', async () => {
  const fragment = encodeReading(readRows().map((e) => ({ name: e.typedName, price: e.raw })));
  if (!fragment) return;
  history.replaceState(null, '', fragment);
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
