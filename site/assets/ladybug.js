// The LadybugBets reading, drawn as a ladybug.
//
// Everything that changes in the drawing encodes a number:
//   - a spot's AREA is proportional to that outcome's implied probability;
//   - the ring lays the implied probabilities end to end, one full turn = 100%;
//   - whatever passes the full turn (the overround) continues in red outside it.
// A spot sits in the direction of its own stretch of ring, joined by a thin line.

export const COLORS = { navy: '#142E50', red: '#C92535', white: '#FFFFFF', gray: '#96989A', moss: '#819B40' };

const SHELL = { x: 0, y: 18, r: 168 };
const HEAD = { x: 0, y: -158, r: 74 }; // spots keep clear of this
const RING = 256;
const OUTER = 271;
const SPOT_SCALE = 0.6; // spot radius at 100%, as a share of the shell radius
const TAU = Math.PI * 2;

const n = (value) => Number(value.toFixed(2));
export const escapeXml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const at = (turn, radius) => [Math.sin(turn * TAU) * radius, -Math.cos(turn * TAU) * radius];

function arc(from, to, radius) {
  const span = Math.min(to - from, 0.9999);
  const [x1, y1] = at(from, radius);
  const [x2, y2] = at(from + span, radius);
  return `M${n(x1)} ${n(y1)}A${radius} ${radius} 0 ${span > 0.5 ? 1 : 0} 1 ${n(x2)} ${n(y2)}`;
}

/** Place spots toward their stretch of ring, then settle overlaps. Deterministic. */
export function layoutSpots(probabilities) {
  let running = 0;
  const spots = probabilities.map((p) => {
    const mid = running + p / 2;
    running += p;
    const r = SHELL.r * SPOT_SCALE * Math.sqrt(p);
    const [dx, dy] = at(mid, Math.max(0, SHELL.r - r - 20));
    const target = { x: SHELL.x + dx, y: SHELL.y + dy };
    return { r, mid, target, x: target.x, y: target.y };
  });

  const contain = (s) => {
    let dx = s.x - HEAD.x;
    let dy = s.y - HEAD.y;
    let distance = Math.hypot(dx, dy) || 1;
    const clear = HEAD.r + s.r + 6;
    if (distance < clear) {
      s.x = HEAD.x + (dx / distance) * clear;
      s.y = HEAD.y + (dy / distance) * clear;
    }
    dx = s.x - SHELL.x;
    dy = s.y - SHELL.y;
    distance = Math.hypot(dx, dy) || 1;
    const limit = SHELL.r - s.r - 10;
    if (distance > limit) {
      s.x = SHELL.x + (dx / distance) * limit;
      s.y = SHELL.y + (dy / distance) * limit;
    }
  };

  const steps = 700;
  for (let step = 0; step < steps; step += 1) {
    const pull = 0.04 * (1 - step / steps) ** 2;
    for (const s of spots) {
      s.x += (s.target.x - s.x) * pull;
      s.y += (s.target.y - s.y) * pull;
    }
    for (let i = 0; i < spots.length; i += 1) {
      for (let j = i + 1; j < spots.length; j += 1) {
        const a = spots[i];
        const b = spots[j];
        const dx = b.x - a.x || 0.01 * (j - i);
        const dy = b.y - a.y || 0.01;
        const distance = Math.hypot(dx, dy);
        const overlap = a.r + b.r + 7 - distance;
        if (overlap > 0) {
          const share = b.r / (a.r + b.r); // the smaller spot moves further
          a.x -= (dx / distance) * overlap * share;
          a.y -= (dy / distance) * overlap * share;
          b.x += (dx / distance) * overlap * (1 - share);
          b.y += (dy / distance) * overlap * (1 - share);
        }
      }
    }
    spots.forEach(contain);
  }
  return spots;
}

const mirrored = (d) => `<path d="${d}"/><path d="${d}" transform="scale(-1 1)"/>`;

function sprig() {
  const { moss } = COLORS;
  const radius = 214;
  let leaves = '';
  [0.425, 0.452, 0.479, 0.506, 0.533, 0.56].forEach((turn, i) => {
    const [x, y] = at(turn, radius);
    const outward = i % 2 === 0;
    const angle = turn * 360 + (outward ? 38 : 142);
    leaves += `<path transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)})" d="M0 0C-9 -8 -9 -20 0 -31C9 -20 9 -8 0 0Z"/>`;
  });
  const [tx, ty] = at(0.583, radius);
  leaves += `<path transform="translate(${n(tx)} ${n(ty)}) rotate(${n(0.583 * 360 + 90)})" d="M0 0C-8 -7 -8 -18 0 -28C8 -18 8 -7 0 0Z"/>`;
  return `<path d="${arc(0.395, 0.583, radius)}" fill="none" stroke="${moss}" stroke-width="3" stroke-linecap="round"/><g fill="${moss}">${leaves}</g>`;
}

function limbs() {
  const { navy, red } = COLORS;
  return `<g fill="none" stroke="${navy}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">${
    mirrored('M134 -82C160 -84 178 -98 190 -128')}${mirrored('M160 26C188 20 206 32 214 62')}${mirrored('M122 122C150 130 164 148 160 180')}</g>` +
    `<g fill="none" stroke="${navy}" stroke-width="5" stroke-linecap="round">${mirrored('M17 -200C20 -218 32 -229 50 -230')}</g>` +
    `<g fill="${red}"><circle cx="54" cy="-230" r="7.5"/><circle cx="-54" cy="-230" r="7.5"/></g>`;
}

function shell() {
  const { red, white } = COLORS;
  return `${limbs()}<circle cx="${SHELL.x}" cy="${SHELL.y}" r="${SHELL.r}" fill="${red}"/>` +
    `<circle cx="${SHELL.x}" cy="${SHELL.y}" r="${SHELL.r - 9}" fill="none" stroke="${white}" stroke-width="2" opacity=".45"/>` +
    `<path d="M0 -96L-6 187L6 187Z" fill="${white}"/>`;
}

function head() {
  const { navy, white } = COLORS;
  return `<path d="M-36 -178C-36 -204 -20 -214 0 -214S36 -204 36 -178Z" fill="${navy}"/>` +
    `<path d="M-100 -116C-108 -158 -72 -186 0 -186S108 -158 100 -116C68 -98 34 -90 0 -90S-68 -98 -100 -116Z" fill="${navy}" stroke="${white}" stroke-width="5"/>` +
    `<g fill="${white}">${mirrored('M94 -126C96 -150 82 -166 58 -174C58 -152 70 -134 94 -126Z')}</g>`;
}

function ring(probabilities) {
  const { navy, red, gray } = COLORS;
  const sum = probabilities.reduce((a, b) => a + b, 0);
  let out = `<g stroke="${gray}" stroke-width="1.5">`;
  for (let i = 0; i < 20; i += 1) {
    const [x1, y1] = at(i / 20, i % 5 === 0 ? 234 : 241);
    const [x2, y2] = at(i / 20, 247);
    out += `<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}"/>`;
  }
  out += `</g><circle r="${RING}" fill="none" stroke="${gray}" stroke-width="1.5" opacity=".6"/>`;

  let running = 0;
  out += `<g class="ring-arcs" fill="none" stroke="${navy}" stroke-width="9">`;
  for (const p of probabilities) {
    const from = running + 0.003;
    const to = Math.min(running + p, 1) - 0.003;
    if (to > from) out += `<path pathLength="1" d="${arc(from, to, RING)}"/>`;
    running += p;
  }
  out += '</g>';
  if (sum > 1.00005) {
    out += `<path class="ring-over" pathLength="1" fill="none" stroke="${red}" stroke-width="9" d="${arc(0, Math.max(sum - 1, 0.002), OUTER)}"/>`;
  }
  return `${out}<path d="M0 -286L0 -247" stroke="${navy}" stroke-width="2"/>`;
}

/**
 * Render a reading as an SVG string.
 * outcomes: [{ name, probability }]; title: accessible description.
 * labels: false leaves the spots unmarked, for use where no caption can explain them.
 */
export function renderLadybug(outcomes, title, { labels = true } = {}) {
  const { navy, white } = COLORS;
  const probabilities = outcomes.map((o) => o.probability);
  const spots = layoutSpots(probabilities);
  let lines = `<g stroke="${navy}" stroke-width="1.5" opacity=".55">`;
  let marks = '';
  spots.forEach((s, i) => {
    const [x, y] = at(s.mid, RING - 5);
    lines += `<path d="M${n(s.x)} ${n(s.y)}L${n(x)} ${n(y)}"/>`;
    marks += `<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r)}" fill="${navy}"/>`;
    const size = Math.min(s.r * 0.5, 40);
    if (!labels || size < 13) return;
    const label = String(outcomes[i].name);
    const nameSize = Math.max(size * 0.56, 19);
    const named = label !== '' && label.length * nameSize * 0.56 < s.r * 1.6 && s.r > 44;
    const common = `text-anchor="middle" fill="${white}" font-family="'Hanken Grotesk', sans-serif"`;
    marks += `<text x="${n(s.x)}" y="${n(s.y + (named ? size * 0.12 : size * 0.35))}" ${common} font-size="${n(size)}" font-weight="700">${(probabilities[i] * 100).toFixed(1)}%</text>`;
    if (named) {
      marks += `<text x="${n(s.x)}" y="${n(s.y + size * 0.12 + nameSize * 1.15)}" ${common} font-size="${n(nameSize)}" font-weight="500">${escapeXml(label)}</text>`;
    }
  });
  lines += '</g>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-288 -290 576 580" role="img" aria-label="${escapeXml(title)}">${ring(probabilities)}${sprig()}${shell()}${lines}${head()}${marks}</svg>`;
}

// Two records as two wings. Mirrored spots hold the same fact from each record,
// so a comparison becomes a test of symmetry. Only the facts passed in are drawn:
// symmetry does not show that the records are valid. Spot size carries no meaning.
const PAIR_SPOTS = [[52, -42], [100, 38], [54, 118]];
const PAIR_RADIUS = 41;

/**
 * facts: three { label, values: [first, second] }, a null value meaning "not given".
 * revealed: mark which pairs differ.
 */
export function renderPair(facts, revealed) {
  const { navy, white } = COLORS;
  let marks = '';
  const spoken = facts.map(({ label, values }, i) => {
    const differs = values[0] !== values[1] && !values.includes(null);
    values.forEach((value, side) => {
      const x = PAIR_SPOTS[i][0] * (side === 0 ? -1 : 1);
      const y = PAIR_SPOTS[i][1];
      const missing = value === null;
      const light = revealed && differs;
      const ink = light ? navy : white;
      marks += missing
        ? `<circle cx="${x}" cy="${y}" r="${PAIR_RADIUS - 2}" fill="none" stroke="${white}" stroke-width="3" stroke-dasharray="7 6"/>`
        : `<circle cx="${x}" cy="${y}" r="${PAIR_RADIUS}" fill="${light ? white : navy}"/>`;
      const text = missing ? 'none' : String(value);
      const size = text.length > 6 ? 17 : 22;
      const common = `x="${x}" text-anchor="middle" fill="${ink}" font-family="'Hanken Grotesk', sans-serif"`;
      marks += `<text ${common} y="${y + 3}" font-size="${size}" font-weight="700">${escapeXml(text)}</text>` +
        `<text ${common} y="${y + 21}" font-size="14.5" font-weight="500">${escapeXml(label)}</text>`;
    });
    const read = values.map((v) => (v === null ? 'not given' : v));
    const state = !revealed ? '' : values.includes(null) ? ' (missing)' : differs ? ' (different)' : ' (same)';
    return `${label} ${read.join(' and ')}${state}`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-240 -244 480 490" role="img" aria-label="${escapeXml(`Ladybug with one record on each wing: ${spoken.join(', ')}`)}">${sprig()}${shell()}${head()}${marks}</svg>`;
}

// A set of yes-or-no events as spots: filled if it happened, open if it did not.
// Spot size and position carry no meaning.
const TALLY_SPOTS = [[46, -44], [104, -14], [46, 28], [108, 58], [54, 102]]
  .flatMap(([x, y]) => [[-x, y], [x, y]]);

/** events: up to ten booleans. */
export function renderTally(events, title) {
  const { navy, white } = COLORS;
  const spots = events.map((happened, i) => {
    const [x, y] = TALLY_SPOTS[i];
    return happened
      ? `<circle cx="${x}" cy="${y}" r="27" fill="${navy}"/>`
      : `<circle cx="${x}" cy="${y}" r="25" fill="none" stroke="${white}" stroke-width="4"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-240 -244 480 490" role="img" aria-label="${escapeXml(title)}">${sprig()}${shell()}${head()}${spots}</svg>`;
}

// Two things that may not be known, as two spots on an opened ladybug. Conceptual:
// rings mean the composition is not fully known and carry no numerical size, a
// dashed outline means not yet drawn, and spot size and wing carry no meaning.
const RINGS = { known: [], unknown: [42, 53, 64, 75], improved: [40, 48] };

/** composition: 'known', 'unknown' or 'improved'. The next draw is always still to come. */
export function renderKnowledge(composition, title) {
  const { navy, red, white } = COLORS;
  const wing = (side, marks) => {
    const id = `wing-${composition}-${side < 0 ? 'left' : 'right'}`;
    const half = (r) => `M0 ${SHELL.y - r}A${r} ${r} 0 0 ${side < 0 ? 0 : 1} 0 ${SHELL.y + r}Z`;
    return `<g transform="rotate(${side * -12} 0 -110)"><clipPath id="${id}"><path d="${half(SHELL.r)}"/></clipPath>` +
      `<path d="${half(SHELL.r)}" fill="${red}"/><g clip-path="url(#${id})">${marks}</g></g>`;
  };
  const rings = RINGS[composition].map((r) => `<circle cx="-80" cy="34" r="${r}" fill="none" stroke="${white}" stroke-width="3.5"/>`).join('');
  const known = `${rings}<circle cx="-80" cy="34" r="30" fill="${navy}"/>`;
  const next = `<circle cx="80" cy="34" r="29" fill="none" stroke="${white}" stroke-width="5" stroke-dasharray="11 9.2"/>`;
  const label = (x, text) => `<path d="M${x} 42L${x} 232" stroke="${navy}" stroke-width="2.5"/>` +
    `<text x="${x}" y="268" text-anchor="middle" fill="${navy}" font-family="'Hanken Grotesk', sans-serif" font-size="35" font-weight="600">${text}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-240 -244 480 530" role="img" aria-label="${escapeXml(title)}">${limbs()}` +
    `<ellipse cx="0" cy="30" rx="62" ry="140" fill="${navy}"/>${wing(-1, known)}${wing(1, next)}${head()}${label(-108, 'Composition')}${label(108, 'Next draw')}</svg>`;
}

// Five people's stated beliefs on an open scale, 0% at one end and 100% at the other.
// Position on the scale encodes the belief. A spot's place on the ladybug, and its
// size, carry no meaning: the line joins each spot to its place on the scale.
const BELIEF_SPOTS = [[-72, 96], [-108, 24], [-66, -56], [106, 10], [76, 88]];
const onScale = (p) => (p - 0.5) * 0.75; // three quarters of a turn, open at the bottom

/** beliefs: five probabilities in ascending order; marks: { middle, price, average }. */
export function renderBeliefs(beliefs, marks, title) {
  const { navy } = COLORS;
  const percent = (p) => `${Math.round(p * 100)}%`;
  const text = (x, y, words, weight = 500) =>
    `<text x="${n(x)}" y="${n(y)}" text-anchor="middle" fill="${navy}" font-family="'Hanken Grotesk', sans-serif" font-size="26" font-weight="${weight}">${words}</text>`;
  const mark = (p, from, to, width) => {
    const [x1, y1] = at(onScale(p), from);
    const [x2, y2] = at(onScale(p), to);
    return `<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}" stroke="${navy}" stroke-width="${width}"/>`;
  };
  let scale = `<path d="${arc(onScale(0), onScale(1), RING)}" fill="none" stroke="${navy}" stroke-width="5"/>`;
  for (let i = 0; i <= 10; i += 1) scale += mark(i / 10, RING - 14, RING, 2);
  [0, 1].forEach((p) => {
    const [x, y] = at(onScale(p), RING + 26);
    scale += mark(p, RING - 20, RING + 8, 5) + text(x, y + 22, percent(p));
  });
  let spots = '';
  beliefs.forEach((p, i) => {
    const [x, y] = BELIEF_SPOTS[i];
    const [u, v] = at(onScale(p), RING);
    spots += `<path d="M${x} ${y}L${n(u)} ${n(v)}" stroke="${navy}" stroke-width="2.5"/>` +
      `<circle cx="${x}" cy="${y}" r="26" fill="${navy}"/><circle cx="${n(u)}" cy="${n(v)}" r="8" fill="${navy}"/>`;
    if (p === marks.middle) return;
    const [lx, ly] = at(onScale(p), RING + 40);
    spots += text(lx, ly + 9, percent(p));
  });
  const named = [['Middle belief', marks.middle, 30, 3], ['Toy price', marks.price, 52, 7], ['Average', marks.average, 30, 3]];
  const labels = named.map(([name, p, length, width], i) => {
    const [x, y] = at(onScale(p), RING + length);
    const shift = [-22, -20, 34][i];
    return mark(p, RING, RING + length, width) + text(x + shift, y - 40, name, 700) + text(x + shift, y - 11, percent(p), i === 1 ? 700 : 500);
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-335 -385 670 620" role="img" aria-label="${escapeXml(title)}">${scale}${shell()}${head()}${spots}${labels}</svg>`;
}

// One quote, so one spot, with the same price written inside it in each notation.
// Encoding as in renderLadybug: spot area against the 100% reference spot, and
// one full turn of the ring = 100%. The rest of the ring is not another outcome.
export function renderNotations(notations, probability, title) {
  const { navy, white } = COLORS;
  const [spot] = layoutSpots([probability]);
  const [x, y] = at(spot.mid, RING - 5);
  const [lx, ly] = at(spot.mid, RING + 46);
  const text = (tx, ty, words, size, fill) =>
    `<text x="${n(tx)}" y="${n(ty)}" text-anchor="middle" fill="${fill}" font-family="'Hanken Grotesk', sans-serif" font-size="${size}" font-weight="700">${escapeXml(words)}</text>`;
  const written = notations.map((words, i) => text(spot.x, spot.y + 10 + (i - (notations.length - 1) / 2) * 32, words, 27, white)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-335 -300 670 600" role="img" aria-label="${escapeXml(title)}">${ring([probability])}${sprig()}${shell()}` +
    `<path d="M${n(spot.x)} ${n(spot.y)}L${n(x)} ${n(y)}" stroke="${navy}" stroke-width="1.5" opacity=".55"/>${head()}` +
    `<circle cx="${n(spot.x)}" cy="${n(spot.y)}" r="${n(spot.r)}" fill="${navy}"/>${written}${text(lx, ly + 10, `${Math.round(probability * 100)}%`, 30, navy)}</svg>`;
}
