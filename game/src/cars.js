// The four cars: their liveries and silhouettes, the arcade physics each one obeys
// (engine, brakes, grip, the ash, the barrier, the crater) and what happens when
// they touch. Driving inputs are plain {throttle, brake, steer} so a keyboard, an
// AI driver and the screenshot autopilot all speak the same language.
import { CAR, TRACK } from './config.js';
import { CRATER, track } from './track.js';

export const EVENT_SCRAPE = 1;
export const EVENT_BUMP = 2;

/**
 * The field. Silhouettes differ — nose length, cabin position, spoiler — so the
 * cars read apart at a glance and at thumbnail size. topSpeed and corner are the
 * AI's skill knobs; the player's car is the reference.
 */
export const CAR_SPECS = [
  { name: 'YOU', car: 'EMBER GT', colour: '#e8490f', trim: '#ffd23a', nose: 0.9, cabin: 0.08, spoiler: 'wing', topSpeed: 600, corner: 1.0, lane: 0 },
  { name: 'ASH VIPER', car: 'ASH VIPER', colour: '#3f9e4d', trim: '#e8f5d8', nose: 1.25, cabin: -0.05, spoiler: 'lip', topSpeed: 596, corner: 0.985, lane: -16 },
  { name: 'BASALT', car: 'BASALT', colour: '#3a6ea8', trim: '#dfe9f5', nose: 0.55, cabin: 0.16, spoiler: 'wing', topSpeed: 590, corner: 0.965, lane: 18 },
  { name: 'MAGMA', car: 'MAGMA', colour: '#a83a8c', trim: '#ffe3f4', nose: 0.8, cabin: -0.14, spoiler: 'none', topSpeed: 602, corner: 0.95, lane: 6 },
];

export function createCar(spec, index) {
  return {
    spec,
    index,
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    sampleIdx: 0,
    lateral: 0,
    dist: 0, // race distance in px along the centreline; negative on the grid
    lap: 1,
    sector: 0,
    finished: false,
    finishTime: 0,
    bestLap: Infinity,
    lastLap: 0,
    lapStart: 0,
    sectorStart: 0,
    bestSectors: [Infinity, Infinity, Infinity],
    lastSectors: [0, 0, 0],
    splitFlash: 0, // seconds left to show the latest sector split (player only)
    splitDelta: 0,
    onAsh: false,
    drifting: false,
    scraping: false,
    speedFactor: 1, // rubber-banding writes here (AI only)
    prevRearL: null,
    prevRearR: null,
  };
}

/** Speed along the car's nose, in px/s (negative when reversing). */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

/** Put a car on the centreline sample `index`, offset sideways, standing still. */
export function placeCar(car, index, lateral) {
  const s = track.sample(index);
  car.x = s.x + -Math.sin(s.angle) * lateral;
  car.y = s.y + Math.cos(s.angle) * lateral;
  car.angle = s.angle;
  car.vx = 0;
  car.vy = 0;
  car.sampleIdx = track.nearest(car.x, car.y, index).index;
  const idx = car.sampleIdx;
  car.dist = (idx <= track.count / 2 ? idx : idx - track.count) * track.spacing;
  car.lateral = lateral;
  car.prevRearL = null;
  car.prevRearR = null;
}

function rearWheels(car) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const nx = -fy;
  const ny = fx;
  const back = -CAR.length * 0.32;
  const side = CAR.width * 0.42;
  return [
    [car.x + fx * back + nx * side, car.y + fy * back + ny * side],
    [car.x + fx * back - nx * side, car.y + fy * back - ny * side],
  ];
}

/**
 * Advance one car by dt under `input`. `fx` carries the particle system and the
 * seeded rng for effects. Returns an EVENT_* bitmask for sounds.
 */
export function stepCar(car, input, dt, fx) {
  let events = 0;
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  let fwd = car.vx * cos + car.vy * sin;
  let lat = car.vx * -sin + car.vy * cos;

  const near = track.nearest(car.x, car.y, car.sampleIdx);
  car.sampleIdx = near.index;
  car.lateral = near.lateral;
  car.onAsh = Math.abs(near.lateral) > TRACK.halfWidth;

  const topSpeed = car.spec.topSpeed * car.speedFactor;
  if (input.throttle > 0 && !car.finished) {
    fwd += CAR.accel * input.throttle * Math.max(0, 1 - fwd / topSpeed) * dt;
  }
  if (input.brake > 0) {
    if (fwd > 12) fwd -= CAR.brake * input.brake * dt;
    else fwd = Math.max(-CAR.reverseMax, fwd - CAR.accel * 0.55 * input.brake * dt);
  }
  fwd -= fwd * CAR.drag * dt;
  if (car.onAsh) {
    // Loose ash: heavy drag and a low ceiling — the short way is the slow way.
    fwd -= fwd * CAR.ashDrag * dt;
  }
  lat *= Math.exp(-(car.onAsh ? CAR.gripAsh : CAR.gripRoad) * dt);

  const steerAuthority = Math.min(Math.abs(fwd) / 130, 1) * (fwd < 0 ? -1 : 1) * (1 - 0.28 * Math.min(Math.abs(fwd) / 620, 1));
  car.angle += input.steer * CAR.steerRate * steerAuthority * dt;

  const ncos = Math.cos(car.angle);
  const nsin = Math.sin(car.angle);
  car.vx = ncos * fwd + -nsin * lat;
  car.vy = nsin * fwd + ncos * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // The rock barrier at the edge of the runoff.
  car.scraping = false;
  const limit = TRACK.halfWidth + TRACK.runoff - 12;
  if (Math.abs(near.lateral) > limit) {
    const s = track.sample(near.index);
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const clamped = Math.sign(near.lateral) * limit;
    car.x = s.x + nx * clamped;
    car.y = s.y + ny * clamped;
    const outward = car.vx * nx + car.vy * ny;
    if (Math.sign(outward) === Math.sign(near.lateral)) {
      car.vx -= nx * outward;
      car.vy -= ny * outward;
    }
    car.vx *= 0.93;
    car.vy *= 0.93;
    car.scraping = true;
    events |= EVENT_SCRAPE;
    fx.particles.sparks(car.x, car.y, 3, Math.atan2(-ny, -nx) + Math.PI / 2);
  }

  // The crater cone inside the hairpin.
  const cdx = car.x - CRATER.x;
  const cdy = car.y - CRATER.y;
  const cd = Math.hypot(cdx, cdy);
  const cMin = CRATER.r + CAR.radius - 4;
  if (cd > 0.01 && cd < cMin) {
    car.x = CRATER.x + (cdx / cd) * cMin;
    car.y = CRATER.y + (cdy / cd) * cMin;
    const radial = (car.vx * cdx + car.vy * cdy) / cd;
    if (radial < 0) {
      car.vx -= (cdx / cd) * radial;
      car.vy -= (cdy / cd) * radial;
    }
    car.vx *= 0.9;
    car.vy *= 0.9;
    car.scraping = true;
    events |= EVENT_SCRAPE;
    fx.particles.sparks(car.x, car.y, 4, Math.atan2(cdy, cdx));
  }

  // Distance along the lap, from the sample-index step since last frame.
  const after = track.nearest(car.x, car.y, car.sampleIdx);
  car.sampleIdx = after.index;
  car.lateral = after.lateral;

  // Tyre dressing: smoke and marks in a drift, dust on the ash, streaks at speed.
  car.drifting = Math.abs(lat) > 82 && Math.abs(fwd) > 120;
  const [rl, rr] = rearWheels(car);
  if (car.drifting) {
    fx.particles.smoke(rl[0], rl[1]);
    fx.particles.smoke(rr[0], rr[1]);
    if (car.prevRearL) {
      fx.particles.skid(car.prevRearL[0], car.prevRearL[1], rl[0], rl[1]);
      fx.particles.skid(car.prevRearR[0], car.prevRearR[1], rr[0], rr[1]);
    }
  }
  if (car.onAsh && Math.abs(fwd) > 90 && fx.rng.chance(0.5)) {
    fx.particles.dust(rl[0], rl[1]);
    fx.particles.dust(rr[0], rr[1]);
  }
  if (fwd > 505 && fx.rng.chance(0.55)) fx.particles.streak(car.x, car.y, car.angle);
  car.prevRearL = rl;
  car.prevRearR = rr;
  return events;
}

/** Circle contact between the field: push apart, trade a little speed, spark on a hard hit. */
export function resolveCollisions(cars, fx) {
  let events = 0;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR.radius * 2;
      if (d < 0.01 || d >= min) continue;
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.55;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
        if (rel < -140) {
          events |= EVENT_BUMP;
          fx.particles.sparks((a.x + b.x) / 2, (a.y + b.y) / 2, 5, Math.atan2(ny, nx));
        }
      }
    }
  }
  return events;
}
