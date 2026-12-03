// The Cinder Lap circuit: a closed loop around a volcano island, defined by control
// points and smoothed into a Catmull-Rom spline, then resampled into evenly spaced
// centreline samples. Everything that needs to know where the road is — physics,
// AI, timing, the minimap — asks this module.
//
// The shape, in driving order: the ash start/finish straight along the south shore,
// a climb up the east coast over the lava-inlet bridge, the north straight, a tight
// hairpin that wraps the crater cone, a return leg, a descent and a middle straight
// back to the start curve.
import { TRACK } from './config.js';

/** Control points of the loop, in driving order (world px, y down). */
const CONTROL_POINTS = [
  [715, 1345], // start/finish, heading east along the ash straight
  [900, 1350],
  [1150, 1345],
  [1520, 1315],
  [1840, 1225], // south-east curve
  [2070, 1010],
  [2150, 790], // lava bridge, south end
  [2130, 540], // lava bridge, north end
  [1950, 350], // north-east curve, now heading west
  [1660, 270], // north straight
  [1390, 255],
  [1200, 262],
  [1010, 315], // hairpin approach, bending south-west
  [905, 362], // hairpin, bending south
  [872, 458], // hairpin apex, the westmost point of the lap
  [948, 548], // hairpin exit, bending east
  [1140, 578], // return leg, heading east
  [1420, 585],
  [1690, 665], // curve bending south
  [1770, 860], // the descent
  [1620, 985], // curve bending west
  [1300, 1015], // middle straight, heading west
  [950, 1025],
  [735, 1090], // curve bending south
  [600, 1115],
  [470, 1180],
  [425, 1270], // south-west corner, the westmost point of the lap
  [490, 1355], // south-west corner exit, swinging east
];

/** The crater cone the hairpin wraps: a solid obstacle just inside the apex. */
export const CRATER = { x: 1010, y: 435, r: 56 };

/** The volcano cone standing in the island's interior (decoration and backdrop). */
export const VOLCANO = { x: 1320, y: 810, r: 50 };

/** The lava inlet the bridge crosses: a river band flowing east to the sea. */
export const LAVA_RIVER = { x0: 1900, x1: 2400, y0: 622, y1: 712 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Wrap an index into [0, count). */
export function wrapIndex(index, count) {
  return ((index % count) + count) % count;
}

/** The shortest signed step from one sample index to another, in (-count/2, count/2]. */
export function indexDelta(from, to, count) {
  let d = (to - from) % count;
  if (d > count / 2) d -= count;
  if (d < -count / 2) d += count;
  return d;
}

function buildTrack() {
  const n = CONTROL_POINTS.length;
  const dense = [];
  const SUBDIVISIONS = 48;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL_POINTS[wrapIndex(i - 1, n)];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[wrapIndex(i + 1, n)];
    const p3 = CONTROL_POINTS[wrapIndex(i + 2, n)];
    for (let j = 0; j < SUBDIVISIONS; j += 1) dense.push(catmullRom(p0, p1, p2, p3, j / SUBDIVISIONS));
  }
  // Arc lengths along the dense polyline.
  const cumulative = [0];
  for (let i = 1; i <= dense.length; i += 1) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const lapLength = cumulative[dense.length];
  const count = Math.floor(lapLength / TRACK.sampleSpacing);
  const spacing = lapLength / count;
  // Resample evenly: sample i sits at arc length i * spacing.
  const xs = new Float64Array(count);
  const ys = new Float64Array(count);
  const angles = new Float64Array(count);
  let seg = 0;
  for (let i = 0; i < count; i += 1) {
    const target = i * spacing;
    while (seg < dense.length - 1 && cumulative[seg + 1] < target) seg += 1;
    const a = dense[seg % dense.length];
    const b = dense[(seg + 1) % dense.length];
    const segLen = cumulative[seg + 1] - cumulative[seg] || 1;
    const f = (target - cumulative[seg]) / segLen;
    xs[i] = a[0] + (b[0] - a[0]) * f;
    ys[i] = a[1] + (b[1] - a[1]) * f;
  }
  for (let i = 0; i < count; i += 1) {
    const prev = wrapIndex(i - 2, count);
    const next = wrapIndex(i + 2, count);
    angles[i] = Math.atan2(ys[next] - ys[prev], xs[next] - xs[prev]);
  }
  // Corner speeds: how fast the road ahead can be taken. Two views of the same
  // bend — the heading change over the next stretch, and the tightest local
  // radius in it (a car holds a bend while v^2/r stays under its grip) — and
  // the slower of the two wins. The AI brakes for these; the player learns them.
  const cornerSpeeds = new Float64Array(count);
  const LOOKAHEAD = 15; // samples, ~150 px
  const GRIP_ACCEL = 470; // px/s^2 of lateral grip the speed is solved from
  for (let i = 0; i < count; i += 1) {
    let turn = 0;
    let maxCurvature = 0;
    for (let j = 0; j < LOOKAHEAD; j += 1) {
      const a = angles[wrapIndex(i + j, count)];
      const b = angles[wrapIndex(i + j + 1, count)];
      let d = b - a;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      turn += Math.abs(d);
      const wide = angles[wrapIndex(i + j + 2, count)] - angles[wrapIndex(i + j - 2, count)];
      let w = wide;
      while (w > Math.PI) w -= 2 * Math.PI;
      while (w < -Math.PI) w += 2 * Math.PI;
      const curvature = Math.abs(w) / (4 * spacing);
      if (curvature > maxCurvature) maxCurvature = curvature;
    }
    const byTurn = 640 * (1 - turn / 2.35);
    const byRadius = maxCurvature > 0.0001 ? Math.sqrt(GRIP_ACCEL / maxCurvature) : 620;
    cornerSpeeds[i] = Math.min(620, Math.max(148, Math.min(byTurn, byRadius)));
  }
  return { xs, ys, angles, cornerSpeeds, count, spacing, lapLength };
}

const built = buildTrack();

export const track = {
  count: built.count,
  spacing: built.spacing,
  lapLength: built.lapLength,
  cornerSpeeds: built.cornerSpeeds,

  /** Sample i's centre point and heading. */
  sample(i) {
    const k = wrapIndex(i, built.count);
    return { x: built.xs[k], y: built.ys[k], angle: built.angles[k] };
  },

  /**
   * The sample nearest to (x, y), searching a window around `hint` (a sample index).
   * Returns the index, the distance to the centreline and the signed lateral offset
   * (positive to the left of the driving direction).
   */
  nearest(x, y, hint) {
    let best = wrapIndex(hint, built.count);
    let bestD2 = Infinity;
    for (let off = -34; off <= 34; off += 1) {
      const k = wrapIndex(hint + off, built.count);
      const dx = x - built.xs[k];
      const dy = y - built.ys[k];
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = k;
      }
    }
    const dx = x - built.xs[best];
    const dy = y - built.ys[best];
    const a = built.angles[best];
    const lateral = -Math.sin(a) * dx + Math.cos(a) * dy;
    return { index: best, distance: Math.sqrt(bestD2), lateral };
  },

  /** True when the sample lies on the lava bridge (east coast, over the inlet). */
  isBridge(i) {
    const k = wrapIndex(i, built.count);
    return built.xs[k] > 2045 && built.ys[k] > 585 && built.ys[k] < 755;
  },
};
