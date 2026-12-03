// The screenshot scenes behind ?shot=hairpin|start|bridge|finish. Each one puts
// the real race into a real state — cars placed on the centreline with real
// speeds, laps and timings derived from the track's own length — and lets the
// normal renderer draw it, so a screenshot is the game exactly as it plays.
// The same seed always stages the same frame.
import { KMH, RACE } from './config.js';
import { track } from './track.js';
import { STATE_COUNTDOWN, STATE_FINISHED, STATE_RACING } from './race.js';

/** The sample index nearest a world point (staging only; a full scan is fine). */
function nearestIndex(x, y) {
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < track.count; i += 1) {
    const s = track.sample(i);
    const d2 = (x - s.x) ** 2 + (y - s.y) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return best;
}

/** Place a car at a race distance (px along the lap, laps included) with a speed. */
function setCar(race, car, dist, lateral, speedPx, latVel = 0) {
  const lapLength = track.lapLength;
  const inLap = ((dist % lapLength) + lapLength) % lapLength;
  const idx = Math.round(inLap / track.spacing) % track.count;
  const s = track.sample(idx);
  car.x = s.x + -Math.sin(s.angle) * lateral;
  car.y = s.y + Math.cos(s.angle) * lateral;
  car.angle = s.angle;
  car.vx = Math.cos(s.angle) * speedPx + -Math.sin(s.angle) * latVel;
  car.vy = Math.sin(s.angle) * speedPx + Math.cos(s.angle) * latVel;
  car.sampleIdx = idx;
  car.lateral = lateral;
  car.dist = dist;
  car.lap = Math.min(RACE.laps, Math.floor(Math.max(dist, 0) / lapLength) + 1);
  car.onAsh = Math.abs(lateral) > 58;
  car.finished = false;
  void race;
}

/** Plausible lap furniture: a best lap from the track length and a race clock. */
function stageTimes(race, car, lapsDone, inLapPx, avgPx) {
  const best = track.lapLength / (avgPx * 1.06);
  car.bestLap = best;
  car.lastLap = track.lapLength / avgPx;
  car.lapStart = 0;
  race.raceTime = lapsDone * car.lastLap + inLapPx / avgPx;
}

function stageStart(race) {
  race.reset(); // the grid, countdown state, everything zeroed
  race.state = STATE_COUNTDOWN;
  race.countdownT = 1.6; // two red lights lit
  race.cars[1].position = 1; // ASH VIPER on pole
  race.player.position = 2;
  race.cars[2].position = 3;
  race.cars[3].position = 4;
  return 'start';
}

function stageHairpin(race) {
  race.reset();
  race.state = STATE_RACING;
  const lapLength = track.lapLength;
  const apexIdx = nearestIndex(872, 458);
  const apexDist = apexIdx * track.spacing;
  const player = race.player;
  // Lap 2, at the crater hairpin, 142 km/h, sliding, a rival on the inside.
  setCar(race, player, lapLength + apexDist, 14, Math.round(142 / KMH), 120);
  player.drifting = true;
  stageTimes(race, player, 1, apexDist, 336);
  const rival = race.cars[1];
  setCar(race, rival, lapLength + apexDist - 58, -34, Math.round(138 / KMH), 60);
  stageTimes(race, rival, 1, apexDist - 58, 330);
  const leader = race.cars[3];
  setCar(race, leader, lapLength + apexDist + 640, 0, 380);
  const fourth = race.cars[2];
  setCar(race, fourth, lapLength + apexDist - 760, 10, 350);
  leader.position = 1;
  player.position = 2;
  rival.position = 3;
  fourth.position = 4;
  // Drift dressing: smoke at the rear tyres, sparks off the slide.
  const fx = Math.cos(player.angle);
  const fy = Math.sin(player.angle);
  const nx = -fy;
  const ny = fx;
  for (let i = 0; i < 7; i += 1) {
    race.particles.smoke(player.x - fx * 16 + nx * (i % 2 ? 10 : -10) + race.rng.range(-6, 6), player.y - fy * 16 + ny * (i % 2 ? 10 : -10) + race.rng.range(-6, 6));
  }
  race.particles.sparks(player.x - fx * 20 - nx * 12, player.y - fy * 20 - ny * 12, 12, player.angle + Math.PI * 0.8);
  race.banner = '';
  return 'hairpin';
}

function stageBridge(race) {
  race.reset();
  race.state = STATE_RACING;
  const lapLength = track.lapLength;
  const bridgeIdx = nearestIndex(2145, 665);
  const bridgeDist = bridgeIdx * track.spacing;
  const player = race.player;
  // Lap 3, flat out over the lava bridge at 231 km/h, the field in tow.
  setCar(race, player, lapLength * 2 + bridgeDist, -6, Math.round(231 / KMH));
  stageTimes(race, player, 2, bridgeDist, 344);
  const chaser1 = race.cars[1];
  setCar(race, chaser1, lapLength * 2 + bridgeDist - 135, 20, Math.round(226 / KMH));
  const chaser2 = race.cars[3];
  setCar(race, chaser2, lapLength * 2 + bridgeDist - 310, -22, Math.round(219 / KMH));
  const chaser3 = race.cars[2];
  setCar(race, chaser3, lapLength * 2 + bridgeDist - 980, 4, Math.round(205 / KMH));
  player.position = 1;
  chaser1.position = 2;
  chaser2.position = 3;
  chaser3.position = 4;
  for (let i = 0; i < 9; i += 1) race.particles.streak(player.x, player.y, player.angle);
  return 'bridge';
}

function stageFinish(race) {
  race.reset();
  race.state = STATE_FINISHED;
  const lapLength = track.lapLength;
  const baseLap = lapLength / 340;
  const winner = baseLap * 3 * 1.012;
  const playerTotal = winner + 3.742;
  const rows = [
    { spec: race.cars[1].spec, total: winner, bestLap: baseLap * 0.972 },
    { spec: race.player.spec, total: playerTotal, bestLap: baseLap * 0.955, isPlayer: true },
    { spec: race.cars[3].spec, total: winner + 8.915, bestLap: baseLap * 1.001 },
    { spec: race.cars[2].spec, total: winner + 15.207, bestLap: baseLap * 1.028 },
  ];
  race.results = rows.map((row, i) => ({
    position: i + 1,
    name: row.spec.name,
    car: row.spec.car,
    colour: row.spec.colour,
    isPlayer: !!row.isPlayer,
    total: row.total,
    gap: row.total - winner,
    bestLap: row.bestLap,
  }));
  // The player rolls over the line; the rest of the field is strung out behind.
  const player = race.player;
  setCar(race, player, lapLength * 3 + 60, 6, 300);
  player.finished = true;
  player.finishTime = playerTotal;
  player.bestLap = baseLap * 0.955;
  player.lastLap = baseLap * 1.01;
  player.position = 2;
  race.raceTime = playerTotal;
  setCar(race, race.cars[1], lapLength * 3 + 420, -10, 330);
  race.cars[1].position = 1;
  setCar(race, race.cars[3], lapLength * 3 - 640, 14, 360);
  race.cars[3].position = 3;
  setCar(race, race.cars[2], lapLength * 3 - 1500, -6, 350);
  race.cars[2].position = 4;
  return 'finish';
}

const SCENES = { hairpin: stageHairpin, start: stageStart, bridge: stageBridge, finish: stageFinish };

/** Stage the named scene on `race`; returns the scene name (unknown = start). */
export function stageShot(name, race) {
  const scene = SCENES[name] ?? stageStart;
  return scene(race);
}
