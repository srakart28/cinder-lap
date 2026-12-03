// The race itself: the grid, the countdown, three laps against three rivals,
// sector and lap timing, live positions and the final results. It owns the cars
// and the particles and advances everything in fixed steps; the renderer only
// reads it, and sounds are requested through the soundEvents bitmask.
import { RACE, STEP } from './config.js';
import { track, indexDelta } from './track.js';
import { CAR_SPECS, createCar, placeCar, stepCar, resolveCollisions, EVENT_SCRAPE, EVENT_BUMP } from './cars.js';
import { driveInput } from './ai.js';
import { createParticles } from './particles.js';
import { createRandom } from './random.js';

export const STATE_TITLE = 'title';
export const STATE_COUNTDOWN = 'countdown';
export const STATE_RACING = 'racing';
export const STATE_FINISHED = 'finished';

export const SOUND_BEEP = 1;
export const SOUND_GO = 2;
export const SOUND_LAP = 4;
export const SOUND_FINISH = 8;
export const SOUND_SCRAPE = 16;
export const SOUND_BUMP = 32;

/** Grid slots as [distance behind the line, lateral offset]: two rows of two. */
const GRID = [
  [52, -29],
  [52, 29],
  [104, -29],
  [104, 29],
];
/** Which car takes which slot: a rival on pole, the player beside it. */
const GRID_ORDER = [1, 0, 2, 3];

export function createRace(seed) {
  const rng = createRandom(seed);
  const particles = createParticles(rng);
  const cars = CAR_SPECS.map((spec, i) => createCar(spec, i));

  const race = {
    rng,
    particles,
    cars,
    player: cars[0],
    state: STATE_TITLE,
    countdownT: 0,
    raceTime: 0,
    goFlash: 0,
    banner: '', // centre-screen word (LAP 2 / FINAL LAP) and how long it stays
    bannerT: 0,
    finishDelay: 0,
    results: [],
    soundEvents: 0,
    autopilot: false, // tests and staged scenes drive the player's car with the AI
    lastCount: -1,

    reset() {
      particles.clear();
      GRID_ORDER.forEach((carIndex, slot) => {
        const [back, side] = GRID[slot];
        const idx = Math.round(-back / track.spacing);
        placeCar(cars[carIndex], idx, side);
        const car = cars[carIndex];
        car.lap = 1;
        car.sector = 0;
        car.finished = false;
        car.finishTime = 0;
        car.bestLap = Infinity;
        car.lastLap = 0;
        car.lapStart = 0;
        car.sectorStart = 0;
        car.bestSectors = [Infinity, Infinity, Infinity];
        car.lastSectors = [0, 0, 0];
        car.splitFlash = 0;
        car.speedFactor = 1;
      });
      this.countdownT = 0;
      this.raceTime = 0;
      this.goFlash = 0;
      this.banner = '';
      this.bannerT = 0;
      this.finishDelay = 0;
      this.results = [];
      this.soundEvents = 0;
      this.lastCount = -1;
      this.state = STATE_COUNTDOWN;
      rankCars(this);
    },

    step(playerInput) {
      this.soundEvents = 0;
      const dt = STEP;
      if (this.state === STATE_COUNTDOWN) {
        this.countdownT += dt;
        const count = Math.floor(this.countdownT);
        if (count !== this.lastCount && count < 3) {
          this.lastCount = count;
          this.soundEvents |= SOUND_BEEP;
        }
        if (this.countdownT >= RACE.countdownSeconds) {
          this.state = STATE_RACING;
          this.goFlash = 0.9;
          this.soundEvents |= SOUND_GO;
          for (const car of cars) {
            car.lapStart = 0;
            car.sectorStart = 0;
          }
        }
        particles.update(dt);
        return;
      }
      if (this.state !== STATE_RACING) {
        particles.update(dt);
        return;
      }
      this.raceTime += dt;
      if (this.goFlash > 0) this.goFlash -= dt;
      if (this.bannerT > 0) this.bannerT -= dt;
      if (this.player.splitFlash > 0) this.player.splitFlash -= dt;

      const fx = { particles, rng };
      const prevIdx = cars.map((car) => car.sampleIdx);
      for (const car of cars) {
        let input;
        if (car === this.player) {
          input = this.autopilot ? driveInput(car, cars, this.player, 0.97) : playerInput;
        } else {
          // Rubber-banding: a gentle hand for a car far behind the player, a
          // gentle brake for one far ahead — the field stays a field.
          const behind = this.player.dist - car.dist;
          car.speedFactor = behind > 420 ? 1.045 : behind < -420 ? 0.955 : 1;
          input = driveInput(car, cars, this.player, 1);
        }
        const events = stepCar(car, input, dt, fx);
        if (car === this.player) {
          if (events & EVENT_SCRAPE) this.soundEvents |= SOUND_SCRAPE;
        }
      }
      const bumps = resolveCollisions(cars, fx);
      if (bumps & EVENT_BUMP) this.soundEvents |= SOUND_BUMP;

      cars.forEach((car, i) => {
        car.dist += indexDelta(prevIdx[i], car.sampleIdx, track.count) * track.spacing;
        updateTiming(this, car);
      });
      rankCars(this);
      particles.update(dt);

      if (this.player.finished && this.state === STATE_RACING) {
        this.finishDelay += dt;
        if (this.finishDelay > 1.1) {
          this.state = STATE_FINISHED;
          this.results = buildResults(this);
          this.soundEvents |= SOUND_FINISH;
        }
      }
    },
  };
  // The title screen backdrop: a field on the grid, waiting.
  GRID_ORDER.forEach((carIndex, slot) => {
    const [back, side] = GRID[slot];
    placeCar(cars[carIndex], Math.round(-back / track.spacing), side);
  });
  rankCars(race);
  return race;
}

function rankCars(race) {
  const order = [...race.cars].sort((a, b) => b.dist - a.dist);
  order.forEach((car, i) => {
    car.position = i + 1;
  });
  race.standings = order;
}

function updateTiming(race, car) {
  if (car.dist < 0) return;
  const lapLength = track.lapLength;
  const lapsDone = Math.floor(car.dist / lapLength);
  const inLap = car.dist - lapsDone * lapLength;
  const sector = Math.min(2, Math.floor((inLap / lapLength) * 3));
  if (sector !== car.sector && car.dist > 1) {
    const sectorTime = race.raceTime - car.sectorStart;
    const doneSector = car.sector;
    car.lastSectors[doneSector] = sectorTime;
    if (car === race.player) {
      // The split is against the best this car had *before* this sector.
      car.splitDelta = isFinite(car.bestSectors[doneSector]) ? sectorTime - car.bestSectors[doneSector] : 0;
      car.splitFlash = isFinite(car.bestSectors[doneSector]) ? 2.2 : 0;
    }
    if (sectorTime < car.bestSectors[doneSector]) car.bestSectors[doneSector] = sectorTime;
    car.sector = sector;
    car.sectorStart = race.raceTime;
  }
  const lap = lapsDone + 1;
  if (lap !== car.lap) {
    const lapTime = race.raceTime - car.lapStart;
    if (car.lap >= 1 && lapTime > 1) {
      car.lastLap = lapTime;
      if (lapTime < car.bestLap) car.bestLap = lapTime;
    }
    car.lap = lap;
    car.lapStart = race.raceTime;
    car.sector = 0;
    car.sectorStart = race.raceTime;
    if (car === race.player && lap <= RACE.laps) {
      race.banner = lap === RACE.laps ? 'FINAL LAP' : `LAP ${lap}`;
      race.bannerT = 1.6;
      race.soundEvents |= SOUND_LAP;
    }
  }
  if (lapsDone >= RACE.laps && !car.finished) {
    // The lap branch above has already timed this final lap (it crossed with
    // the line); all that is left is to record the finish itself.
    car.finished = true;
    car.finishTime = race.raceTime;
  }
}

function buildResults(race) {
  const winnerTime = Math.min(...race.cars.filter((c) => c.finished).map((c) => c.finishTime));
  const rows = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  return rows.map((car, i) => ({
    position: i + 1,
    name: car.spec.name,
    car: car.spec.car,
    colour: car.spec.colour,
    isPlayer: car === race.player,
    total: car.finished ? car.finishTime : null,
    gap: car.finished ? car.finishTime - winnerTime : null,
    bestLap: isFinite(car.bestLap) ? car.bestLap : null,
  }));
}

/** mm:ss.mmm, or "--:--.---" when there is no time yet. */
export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds === null || seconds === undefined) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** A short race-clock readout: m:ss.t */
export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
