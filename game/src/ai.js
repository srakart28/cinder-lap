// The AI drivers — and the autopilot the screenshots and play-tests use for the
// player's car. A driver steers at a point a little way up the centreline, aims
// for the corner speed the track allows there, and minds the car in front. Each
// AI has its own lane offset and cornering nerve from its spec; rubber-banding
// keeps the field close without ever being visible about it.
import { track } from './track.js';
import { forwardSpeed } from './cars.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/**
 * The input `car` would give this step, driving against `field` (all cars) with
 * `player` as the rubber-band reference. `skill` scales corner speeds (the
 * autopilot drives the player's car at 0.97 so a staged race stays honest).
 */
export function driveInput(car, field, player, skill = 1) {
  const speed = forwardSpeed(car);
  const lookahead = 80 + Math.abs(speed) * 0.42;
  const aheadIdx = car.sampleIdx + Math.round(lookahead / track.spacing);
  const target = track.sample(aheadIdx);
  const lane = car.spec.lane + Math.sin(car.dist * 0.004 + car.index * 2.1) * 7;
  const tx = target.x + -Math.sin(target.angle) * lane;
  const ty = target.y + Math.cos(target.angle) * lane;
  const wanted = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(wanted - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // The pace the road ahead allows: the slowest corner speed in the braking window.
  // (car.speedFactor is the race's rubber-band, written per step for the AI cars.)
  let targetSpeed = car.spec.topSpeed * car.speedFactor;
  const window = 6 + Math.round(Math.abs(speed) / track.spacing / 6);
  for (let j = 0; j < window; j += 2) {
    const cs = track.cornerSpeeds[(car.sampleIdx + j * 2) % track.count] * car.spec.corner * skill;
    if (cs < targetSpeed) targetSpeed = cs;
  }
  if (car.onAsh) targetSpeed = Math.min(targetSpeed, 260);

  // Mind the car in front: match it rather than climb over it.
  for (const other of field) {
    if (other === car) continue;
    const gap = other.dist - car.dist;
    if (gap > 0 && gap < 64) {
      const sideGap = Math.abs(other.lateral - car.lateral);
      if (sideGap < 26) targetSpeed = Math.min(targetSpeed, Math.max(120, forwardSpeed(other) * 0.96));
    }
  }

  let throttle = 0;
  let brake = 0;
  if (speed < targetSpeed - 6) throttle = 1;
  else if (speed > targetSpeed + 26) brake = 1;
  else if (speed > targetSpeed + 4) brake = 0.35;
  return { throttle, brake, steer };
}
