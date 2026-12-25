// What may be said about two price records. Deterministic; no tolerance, no
// averaging, no precedence between providers. One rule is this lesson's own and is
// marked LESSON POLICY below. The rest follows docs/SPOT_ONTOLOGY.md,
// docs/TEMPORAL_GOVERNANCE.md and docs/CONFLICT_AND_DEDUPLICATION.md.
//
// A record: {
//   state,                       admission state: 'ADMITTED' or 'QUARANTINED'
//   conflict,                    true if flagged CONFLICTING_SOURCE_ASSERTIONS
//   event, market, outcome,      canonical identities
//   operator,                    canonical identity, never the reported name
//   provider, reportedAs,        who passed the price on, and the name they used
//   price,                       decimal
//   observedAt, recordedAt       source time (null if not given), arrival time
// }
import { parsePrice, impliedProbability } from './odds.js';

const TIMESTAMP = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;

// Date.parse turns 30 February into 2 March, so the calendar date is checked by itself.
function isCalendarDate(date) {
  const value = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(value) && new Date(value).toISOString().slice(0, 10) === date;
}

/** Milliseconds, or null when no usable source time was given. Arrival time never stands in. */
function sourceTime(record) {
  const match = typeof record.observedAt === 'string' && TIMESTAMP.exec(record.observedAt);
  if (!match || !isCalendarDate(match[1])) return null;
  const value = Date.parse(record.observedAt);
  return Number.isNaN(value) ? null : value;
}

const same = (a, b, key) => Boolean(a[key]) && a[key] === b[key];

/**
 * Returns { verdict, gapSeconds, implied: [first, second], order }.
 * gapSeconds is null when either source time is missing. order lists the record
 * indexes from earlier to later, and is present only for MOVEMENT.
 */
export function compareRecords(a, b) {
  const prices = [a, b].map((r) => parsePrice(r.price));
  const times = [a, b].map(sourceTime);
  const gapSeconds = times.includes(null) ? null : Math.abs(times[1] - times[0]) / 1000;
  const implied = prices.map((p) => (p.ok ? impliedProbability(p.decimal) : null));
  const result = (verdict, extra) => ({ verdict, gapSeconds, implied, ...extra });

  if (implied.includes(null) || [a, b].some((r) => !r.event || !r.market || !r.outcome || !r.operator || !r.provider)) {
    return result('NOT_USABLE');
  }
  if (!['event', 'market', 'outcome'].every((key) => same(a, b, key))) return result('DIFFERENT_QUESTION');

  const contradicts = same(a, b, 'operator') && same(a, b, 'provider') && gapSeconds === 0
    && prices[0].decimal !== prices[1].decimal;
  if (a.conflict || b.conflict || contradicts) return result('CONFLICT');
  if (a.state !== 'ADMITTED' || b.state !== 'ADMITTED') return result('NOT_USABLE');

  if (!same(a, b, 'operator')) return result('TWO_OPERATORS');
  // LESSON POLICY, not an ontology rule. Movement does not require one provider,
  // and governed evidence could support it across providers. The lesson has no
  // such evidence, so it withholds the reading whatever the source times are.
  if (!same(a, b, 'provider')) return result('ONE_OPERATOR_TWICE');
  if (gapSeconds === null) return result('NO_SOURCE_TIME');
  if (prices[0].decimal === prices[1].decimal) return result('UNCHANGED');
  return result('MOVEMENT', { order: times[0] < times[1] ? [0, 1] : [1, 0] });
}
