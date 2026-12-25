// Odds arithmetic for the Probability Lab.
// Every formula here is defined in docs/METHODOLOGY.md. No network, no storage.

/** Decimal prices the Lab supports. Outside this range the arithmetic stops being meaningful. */
export const MIN_DECIMAL = 1.001;
export const MAX_DECIMAL = 10000;
const EPSILON = 1e-9;

/**
 * Read a price as typed. The notation decides the format:
 *   "11/10" fractional, "+110" / "-150" American, "2.10" decimal.
 * Returns { ok: true, format, decimal } or { ok: false, reason }.
 */
export function parsePrice(raw) {
  const parsed = readNotation(raw);
  if (!parsed.ok) return parsed;
  const { decimal } = parsed;
  if (!Number.isFinite(decimal) || decimal < MIN_DECIMAL - EPSILON || decimal > MAX_DECIMAL + EPSILON) {
    return { ok: false, reason: 'The Lab reads prices from 1.001 to 10000 in decimal terms.' };
  }
  return parsed;
}

function readNotation(raw) {
  const text = String(raw).trim().replace(/\u2212/g, '-').replace(/\s*\/\s*/g, '/');
  if (text === '') return { ok: false, reason: 'empty' };

  if (/^(evens?|evs)$/i.test(text)) return { ok: true, format: 'fractional', decimal: 2 };

  if (text.includes('/')) {
    const m = /^(\d{1,6}(?:\.\d+)?)\/(\d{1,6}(?:\.\d+)?)$/.exec(text);
    if (!m || Number(m[1]) <= 0 || Number(m[2]) <= 0) {
      return { ok: false, reason: 'Fractional prices look like 11/10.' };
    }
    return { ok: true, format: 'fractional', decimal: 1 + Number(m[1]) / Number(m[2]) };
  }

  if (/^[+-]/.test(text)) {
    const value = Number(text.slice(1));
    if (!/^\d{1,7}(\.\d+)?$/.test(text.slice(1)) || value < 100) {
      return { ok: false, reason: 'American prices are +100 or higher, or -100 or lower.' };
    }
    return { ok: true, format: 'American', decimal: text[0] === '+' ? 1 + value / 100 : 1 + 100 / value };
  }

  const decimalText = text.replace(',', '.');
  if (!/^(\d{1,7}(\.\d*)?|\.\d+)$/.test(decimalText)) {
    return { ok: false, reason: 'Try a price like 2.10, 11/10 or +110.' };
  }
  const decimal = Number(decimalText);
  if (decimal <= 1) return { ok: false, reason: 'A decimal price must be above 1.' };
  return { ok: true, format: 'decimal', decimal };
}

/** Implied probability, which is also the break-even probability: 1 / d. */
export const impliedProbability = (decimal) => 1 / decimal;

export const bookSum = (probabilities) => probabilities.reduce((sum, p) => sum + p, 0);

/** A normalized set, or null if it does not actually sum to 1. */
function verified(values) {
  const valid = values.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
  return valid && Math.abs(bookSum(values) - 1) < 1e-9 ? values : null;
}

/** Proportional method: divide each implied probability by the book sum. */
export function normalizeProportional(probabilities) {
  const sum = bookSum(probabilities);
  return verified(probabilities.map((p) => p / sum));
}

/** Power method: raise each implied probability to one exponent k so they sum to 1. Null if no such k is found. */
export function normalizePower(probabilities) {
  if (probabilities.length < 2) return null;
  let low = 0;
  let high = 1;
  const total = (k) => probabilities.reduce((sum, p) => sum + p ** k, 0);
  while (total(high) > 1) {
    high *= 2;
    if (high > 1e6) return null; // supported prices need k below about 2,100
  }
  for (let i = 0; i < 200; i += 1) {
    const mid = (low + high) / 2;
    if (total(mid) > 1) low = mid;
    else high = mid;
  }
  const k = (low + high) / 2;
  return verified(probabilities.map((p) => p ** k));
}

/** Decimal to American. `exact` is false when the shown integer is rounded. */
export function toAmerican(decimal) {
  const value = decimal >= 2 ? (decimal - 1) * 100 : -100 / (decimal - 1);
  const rounded = Math.round(value);
  return {
    text: `${rounded > 0 ? '+' : '\u2212'}${Math.abs(rounded)}`,
    exact: Math.abs(value - rounded) < 1e-6,
  };
}

/** Decimal to the nearest fraction: denominator up to 100, or up to 1000 when that is too coarse. */
export function toFractional(decimal) {
  const target = decimal - 1;
  let best = { n: 1, d: 100, error: Infinity };
  for (let d = 1; d <= 1000; d += 1) {
    if (d === 101 && best.error / target < 0.005) break;
    const n = Math.max(1, Math.round(target * d));
    const error = Math.abs(n / d - target);
    if (error < best.error - 1e-9) best = { n, d, error };
  }
  return { text: `${best.n}/${best.d}`, exact: best.error < 1e-6 };
}

export const formatPercent = (p) => (p > 0 && p < 0.0005 ? '<0.1%' : `${(p * 100).toFixed(1)}%`);
