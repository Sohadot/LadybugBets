// A reading as a link fragment. An incomplete market is never encoded, and a
// fragment that cannot be opened whole is refused rather than trimmed.
import { parsePrice } from './odds.js';

export const MAX_OUTCOMES = 8;

/** rows: [{ name, price }] as typed. Returns a fragment, or null unless every row has a valid price. */
export function encodeReading(rows) {
  if (rows.length === 0 || rows.length > MAX_OUTCOMES) return null;
  if (!rows.every((row) => parsePrice(row.price).ok)) return null;
  const params = new URLSearchParams();
  rows.forEach((row) => {
    params.append('n', row.name.trim());
    params.append('p', row.price.trim());
  });
  return `#${params}`;
}

/** Returns { status: 'none' | 'refused' | 'ok', rows }. Unreadable prices are kept, so they stay visible. */
export function decodeReading(fragment) {
  const params = new URLSearchParams(fragment.replace(/^#/, ''));
  const names = params.getAll('n');
  const prices = params.getAll('p');
  if (names.length === 0 && prices.length === 0) return { status: 'none', rows: [] };
  if (prices.length === 0 || names.length !== prices.length || prices.length > MAX_OUTCOMES || prices.some((p) => p.length > 14)) {
    return { status: 'refused', rows: [] };
  }
  return { status: 'ok', rows: prices.map((price, i) => ({ name: names[i].slice(0, 24), price })) };
}
