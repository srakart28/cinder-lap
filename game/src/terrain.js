// The island itself, painted once onto an offscreen canvas: sea, ash shore, the
// road with its kerbs, the lava inlet and its bridge, the crater the hairpin wraps
// and the volcano in the middle. The renderer blits the part of this canvas the
// camera can see; only cars, marks and weather move.
import { PALETTE, TRACK, WORLD } from './config.js';
import { CRATER, LAVA_RIVER, VOLCANO, track } from './track.js';
import { createRandom } from './random.js';

const HALF = TRACK.halfWidth;
const BARRIER = HALF + TRACK.runoff; // lateral distance of the rock barrier

function centrelinePath(ctx, from, to, step) {
  ctx.beginPath();
  for (let i = from; i <= to; i += step) {
    const s = track.sample(i);
    if (i === from) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  }
  ctx.closePath();
}

function offsetPoints(sign, lateral) {
  const pts = [];
  for (let i = 0; i < track.count; i += 3) {
    const s = track.sample(i);
    pts.push([s.x + -Math.sin(s.angle) * lateral * sign, s.y + Math.cos(s.angle) * lateral * sign]);
  }
  return pts;
}

function strokePoints(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.stroke();
}

/** Distance from a point to the centreline, coarsely (every 6th sample is enough for dressing). */
function roughDistance(x, y) {
  let best = Infinity;
  for (let i = 0; i < track.count; i += 6) {
    const s = track.sample(i);
    const d = (x - s.x) ** 2 + (y - s.y) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

function paintSea(ctx, rng) {
  ctx.fillStyle = PALETTE.sea;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.fillStyle = PALETTE.seaDeep;
  for (let i = 0; i < 46; i += 1) {
    ctx.globalAlpha = 0.07;
    ctx.beginPath();
    ctx.ellipse(rng.range(0, WORLD.width), rng.range(0, WORLD.height), rng.range(60, 220), rng.range(18, 60), rng.range(0, 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintLand(ctx) {
  // The island is the centreline stroked wide: sand rim first, then the ash plain.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = (BARRIER + 74) * 2;
  centrelinePath(ctx, 0, track.count, 3);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.ash;
  ctx.lineWidth = (BARRIER + 48) * 2;
  centrelinePath(ctx, 0, track.count, 3);
  ctx.stroke();
}

function paintGroundTexture(ctx, rng) {
  // Basalt patches and rocks on the plain, kept clear of the road and its runoff.
  for (let i = 0; i < 260; i += 1) {
    const x = rng.range(60, WORLD.width - 60);
    const y = rng.range(60, WORLD.height - 60);
    const d = roughDistance(x, y);
    if (d < BARRIER + 26 || d > BARRIER + 330) continue;
    ctx.fillStyle = rng.chance(0.6) ? PALETTE.basalt : PALETTE.ashDark;
    ctx.globalAlpha = rng.range(0.25, 0.6);
    ctx.beginPath();
    ctx.ellipse(x, y, rng.range(8, 30), rng.range(5, 18), rng.range(0, 3), 0, Math.PI * 2);
    ctx.fill();
  }
  // Grit on the runoff itself, so running wide reads as loose ash.
  ctx.fillStyle = PALETTE.ashDark;
  for (let i = 0; i < 700; i += 1) {
    const s = track.sample(rng.int(0, track.count - 1));
    const side = rng.chance(0.5) ? -1 : 1;
    const lat = side * rng.range(HALF + 8, BARRIER - 10);
    const x = s.x + -Math.sin(s.angle) * lat;
    const y = s.y + Math.cos(s.angle) * lat;
    ctx.globalAlpha = rng.range(0.15, 0.4);
    ctx.fillRect(x, y, rng.range(2, 5), rng.range(2, 5));
  }
  ctx.globalAlpha = 1;
}

function paintLava(ctx) {
  // The inlet: a crust-edged river of lava running east from its source pool,
  // passing under the bridge and out to the sea.
  const { x0, x1, y0, y1 } = LAVA_RIVER;
  ctx.fillStyle = PALETTE.lavaCrust;
  ctx.fillRect(x0 - 26, y0 - 16, x1 - x0 + 26, y1 - y0 + 32);
  ctx.fillStyle = PALETTE.lava;
  ctx.fillRect(x0 - 10, y0, x1 - x0 + 10, y1 - y0);
  ctx.fillStyle = PALETTE.lavaHot;
  ctx.fillRect(x0 - 10, (y0 + y1) / 2 - 9, x1 - x0 + 10, 18);
  // Source pool at the river's west end.
  ctx.fillStyle = PALETTE.lavaCrust;
  ctx.beginPath();
  ctx.arc(x0 + 6, (y0 + y1) / 2, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lava;
  ctx.beginPath();
  ctx.arc(x0 + 6, (y0 + y1) / 2, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lavaHot;
  ctx.beginPath();
  ctx.arc(x0 + 6, (y0 + y1) / 2, 20, 0, Math.PI * 2);
  ctx.fill();
}

function paintVolcano(ctx, rng) {
  const { x, y, r } = VOLCANO;
  const rings = [
    [r, PALETTE.basalt],
    [r * 0.74, '#5d574d'],
    [r * 0.48, PALETTE.ashDark],
    [r * 0.27, PALETTE.lavaCrust],
    [r * 0.17, PALETTE.lava],
    [r * 0.08, PALETTE.lavaHot],
  ];
  for (const [radius, colour] of rings) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rock speckle so the cone reads as ground, not a target.
  for (let i = 0; i < 26; i += 1) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(r * 0.3, r * 0.98);
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.20)' : 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rng.range(2, 6), 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintCrater(ctx) {
  // The cone the hairpin wraps: a rock rim with a lava heart.
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.arc(CRATER.x, CRATER.y, CRATER.r + 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lavaCrust;
  ctx.beginPath();
  ctx.arc(CRATER.x, CRATER.y, CRATER.r + 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lava;
  ctx.beginPath();
  ctx.arc(CRATER.x, CRATER.y, CRATER.r - 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.lavaHot;
  ctx.beginPath();
  ctx.arc(CRATER.x, CRATER.y, CRATER.r - 26, 0, Math.PI * 2);
  ctx.fill();
}

function paintRoad(ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Kerbs: alternating red and pale segments under the asphalt edge.
  for (let i = 0; i < track.count; i += 1) {
    const a = track.sample(i);
    const b = track.sample(i + 1);
    ctx.strokeStyle = Math.floor(i / 5) % 2 === 0 ? PALETTE.kerb : PALETTE.asphaltEdge;
    ctx.lineWidth = HALF * 2 + 11;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Asphalt.
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = HALF * 2;
  centrelinePath(ctx, 0, track.count, 2);
  ctx.stroke();
  // Edge lines.
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 3;
  strokePoints(ctx, offsetPoints(1, HALF - 5));
  strokePoints(ctx, offsetPoints(-1, HALF - 5));
  ctx.globalAlpha = 1;
  // Centre dashes.
  ctx.strokeStyle = 'rgba(240, 238, 230, 0.30)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 36]);
  centrelinePath(ctx, 0, track.count, 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function paintBarrier(ctx) {
  // The rock barrier ringing the runoff, both sides of the road: a dashed band
  // of boulders rather than a wall, so parallel stretches stay readable.
  for (const sign of [1, -1]) {
    ctx.strokeStyle = 'rgba(52, 47, 40, 0.55)';
    ctx.lineWidth = 3;
    strokePoints(ctx, offsetPoints(sign, BARRIER - 9));
    ctx.strokeStyle = '#574e40';
    ctx.lineWidth = 12;
    ctx.setLineDash([24, 21]);
    ctx.lineDashOffset = sign > 0 ? 0 : 12;
    strokePoints(ctx, offsetPoints(sign, BARRIER));
    ctx.setLineDash([]);
  }
}

function paintBridge(ctx) {
  // The deck over the inlet: a steel span with rails, drawn over the road where
  // the centreline crosses the lava, with its shadow on the lava below.
  const span = [];
  for (let i = 0; i < track.count; i += 1) if (track.isBridge(i)) span.push(i);
  if (span.length === 0) return;
  const pts = span.map((i) => track.sample(i));
  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = HALF * 2 + 4;
  ctx.beginPath();
  pts.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x + 7, s.y + 10) : ctx.lineTo(s.x + 7, s.y + 10)));
  ctx.stroke();
  ctx.strokeStyle = '#6a4e33';
  ctx.lineWidth = HALF * 2 + 1;
  ctx.beginPath();
  pts.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
  ctx.stroke();
  // Plank seams across the deck.
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 3;
  pts.forEach((s, i) => {
    if (i % 3 !== 0) return;
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    ctx.beginPath();
    ctx.moveTo(s.x - nx * HALF, s.y - ny * HALF);
    ctx.lineTo(s.x + nx * HALF, s.y + ny * HALF);
    ctx.stroke();
  });
  // Rails.
  for (const sign of [1, -1]) {
    ctx.strokeStyle = '#d8d3c8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    pts.forEach((s, i) => {
      const x = s.x + -Math.sin(s.angle) * (HALF + 3) * sign;
      const y = s.y + Math.cos(s.angle) * (HALF + 3) * sign;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}

function paintStartLine(ctx) {
  // Chequered start/finish band across the road at sample 0, plus the grid slots
  // behind it: two rows of two, waiting for the field.
  const s = track.sample(0);
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  const tx = Math.cos(s.angle);
  const ty = Math.sin(s.angle);
  const cols = 8;
  const rows = 2;
  const cell = (HALF * 2) / cols;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f2f0e9' : '#17181c';
      const along = -7 + r * cell * 0.62;
      const across = -HALF + c * cell;
      const cx = s.x + tx * along + nx * across;
      const cy = s.y + ty * along + ny * across;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s.angle);
      ctx.fillRect(-cell * 0.31, -cell / 2, cell * 0.62, cell);
      ctx.restore();
    }
  }
  // Grid slots.
  ctx.strokeStyle = 'rgba(242,240,233,0.55)';
  ctx.lineWidth = 3;
  for (const [back, side] of [[52, -29], [52, 29], [104, -29], [104, 29]]) {
    const idx = Math.round(-back / track.spacing);
    const g = track.sample(idx);
    const gx = g.x + -Math.sin(g.angle) * side;
    const gy = g.y + Math.cos(g.angle) * side;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(g.angle);
    ctx.strokeRect(-26, -14, 52, 28);
    ctx.restore();
  }
}

/** Paint the whole island and return the canvas (2400x1600). Deterministic. */
export function createTerrain() {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  const ctx = canvas.getContext('2d');
  const rng = createRandom(20261202);
  paintSea(ctx, rng);
  paintLand(ctx);
  paintGroundTexture(ctx, rng);
  paintLava(ctx);
  paintVolcano(ctx, rng);
  paintRoad(ctx);
  paintBarrier(ctx);
  paintBridge(ctx);
  paintCrater(ctx);
  paintStartLine(ctx);
  return canvas;
}
