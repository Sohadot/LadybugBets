// The five lesson cases. Every record is invented for teaching: these are not
// market observations. Verdicts are computed by compare.js, never written here.

const DOCS = 'https://github.com/Sohadot/LadybugBets/blob/main/docs/';
const at = (time) => `2027-03-14T${time}Z`;
const record = (price, observed, recorded, changes = {}) => ({
  state: 'ADMITTED',
  conflict: false,
  event: 'violet-marigold',
  market: 'match-result',
  outcome: 'Home win',
  operator: 'Operator A',
  provider: 'Provider A',
  reportedAs: 'Operator A',
  price,
  observedAt: observed && at(observed),
  recordedAt: at(recorded),
  ...changes,
});

export const CHOICES = [
  ['MOVEMENT', 'One price moved'],
  ['TWO_OPERATORS', 'Two operators differ'],
  ['ONE_OPERATOR_TWICE', 'One operator, reported twice'],
  ['NO_SOURCE_TIME', 'The order in time is unknown'],
  ['CONFLICT', 'The reports conflict'],
];

export const CASES = [
  {
    id: 'LESSON-1',
    records: [record('2.10', '14:58:30', '14:58:32'), record('2.12', '14:59:00', '14:59:02')],
    title: 'One price moved.',
    seen: 'Operator A showed 2.10 and, thirty seconds later, 2.12.',
    note: 'A higher price means a lower implied probability.',
    unknown: 'Why it moved, whether it will move again, and who will win.',
    rule: 'A movement needs the same event, market, outcome and operator, and two different, valid source times.',
    source: ['Spot Ontology: Movement', `${DOCS}SPOT_ONTOLOGY.md#2-movement-spot`],
  },
  {
    id: 'LESSON-2',
    records: [
      record('2.10', '14:58:30', '14:58:32'),
      record('2.05', '14:58:29', '14:58:32', { operator: 'Operator B', reportedAs: 'Operator B' }),
    ],
    title: 'Two operators differ.',
    seen: 'Operator A showed 2.10. One second earlier, Operator B showed 2.05.',
    note: 'This is a disagreement to inspect, not a change in either price.',
    unknown: 'Which price is closer to right, if either. We also have no rule for how close in time is close enough, so we show the gap and leave it there.',
    rule: 'Prices from different operators can sit side by side. The difference between them is not a movement.',
    source: ['Spot Ontology: Consensus', `${DOCS}SPOT_ONTOLOGY.md#4-consensus-spot`],
  },
  {
    id: 'LESSON-3',
    records: [
      record('2.12', '14:59:00', '14:59:02', { reportedAs: 'OP-A' }),
      record('2.11', '14:59:00', '14:59:05', { provider: 'Provider B', reportedAs: 'A Online' }),
    ],
    title: 'One operator, reported twice.',
    seen: 'Two providers passed on a price for the same moment, under two names. Both names belong to Operator A.',
    note: 'The gap is between two reports, not between two operators.',
    unknown: 'Why the reports differ, and which one is right. Both are kept and neither is preferred. This lesson never reads a movement across two providers. That is its own cautious choice: with better evidence, such a reading could be possible.',
    rule: 'Two providers are not two opinions. Trace each name to the operator behind it before comparing.',
    source: ['Conflict and Deduplication: cross-provider disagreement', `${DOCS}CONFLICT_AND_DEDUPLICATION.md#cross-provider-disagreement`],
  },
  {
    id: 'LESSON-4',
    records: [record('2.10', '14:58:30', '14:58:32'), record('2.14', null, '14:59:40')],
    title: 'The order in time is unknown.',
    seen: 'Operator A showed 2.10 at 14:58:30. A second price, 2.14, arrived without a source time.',
    note: 'The two prices differ, but that is not yet a change over time.',
    unknown: 'When 2.14 was shown. 14:59:40 is when the record arrived. The price itself could be older than 2.10.',
    rule: 'A price without a source time can still be read as a price. It cannot show a movement.',
    source: ['Temporal Governance: movement eligibility', `${DOCS}TEMPORAL_GOVERNANCE.md#movement-eligibility`],
  },
  {
    id: 'LESSON-5',
    records: [
      record('2.10', '14:58:30', '14:58:32', { state: 'QUARANTINED', conflict: true }),
      record('2.55', '14:58:30', '14:58:32', { state: 'QUARANTINED', conflict: true }),
    ],
    title: 'The reports conflict.',
    seen: 'One provider gave two prices for the same operator, outcome and moment.',
    note: 'Outcome, operator, provider and source time all match, but the prices do not. That is what makes it a conflict.',
    unknown: 'Which price was really shown, if either.',
    rule: 'Keep both, mark the conflict, and draw nothing from either until it is resolved. Do not average them or let the later one win.',
    source: ['Conflict and Deduplication: same-provider conflict', `${DOCS}CONFLICT_AND_DEDUPLICATION.md#same-provider-conflict`],
  },
];
