// Wording shared by the interactive lesson and its written version, so the two
// cannot drift apart. renderWrittenCases() produces the HTML kept in
// compare/index.html; tests/site checks that the page matches it.
import { CASES } from './cases.js';
import { compareRecords } from './compare.js';
import { escapeXml } from './ladybug.js';

export const clock = (stamp) => (stamp ? stamp.slice(11, 19) : null);
const percent = (p) => `${(p * 100).toFixed(2)}%`;

export const FACTS = [
  ['Price', (r) => r.price],
  ['Outcome', (r) => r.outcome],
  ['Operator', (r) => r.operator],
  ['Reported as', (r) => r.reportedAs],
  ['Reported by', (r) => r.provider],
  ['Source time', (r) => clock(r.observedAt) || 'Not given'],
  ['Arrived', (r) => clock(r.recordedAt)],
];

export function calculation({ verdict, implied, gapSeconds, order }) {
  const points = `${(Math.abs(implied[0] - implied[1]) * 100).toFixed(2)} points`;
  if (verdict === 'MOVEMENT') {
    const [from, to] = order.map((i) => implied[i]);
    return `Implied probability went from ${percent(from)} to ${percent(to)}, ${to < from ? 'down' : 'up'} ${points}, over ${gapSeconds} seconds.`;
  }
  if (verdict === 'CONFLICT') {
    return `The prices would imply ${percent(implied[0])} and ${percent(implied[1])}, but neither can be used while the records conflict.`;
  }
  const gap = gapSeconds > 0 ? ` The source times are ${gapSeconds} ${gapSeconds === 1 ? 'second' : 'seconds'} apart.` : '';
  return `The prices imply ${percent(implied[0])} and ${percent(implied[1])}, ${points} apart.${gap}`;
}

export function renderWrittenCases() {
  return CASES.map(({ records, title, seen, note, unknown, rule, source }, i) => {
    const rows = FACTS.map(([name, read]) =>
      `<tr><th scope="row">${name}</th>${records.map((r) => `<td>${escapeXml(read(r))}</td>`).join('')}</tr>`).join('\n');
    return `<details>
<summary><h3>Case ${i + 1}: ${records.map((r) => r.price).join(' and ')}</h3></summary>
<table class="records">
<thead><tr><th scope="col">Fact</th><th scope="col">Record 1</th><th scope="col">Record 2</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
<h4>${escapeXml(title)}</h4>
<p><strong>What was seen.</strong> ${escapeXml(seen)}</p>
<p><strong>What can be calculated.</strong> ${escapeXml(`${calculation(compareRecords(...records))} ${note}`)}</p>
<p><strong>What stays unknown.</strong> ${escapeXml(unknown)}</p>
<p><strong>The rule.</strong> ${escapeXml(rule)} <a href="${source[1]}">${escapeXml(source[0])}</a></p>
</details>`;
  }).join('\n');
}
