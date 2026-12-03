// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps, and the renderer paints what is there. Screens: title, race
// (countdown, racing), paused and the finish table.
//
// ?seed=N fixes the race's random source. ?shot=hairpin|start|bridge|finish
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRace, STATE_FINISHED, STATE_RACING, STATE_TITLE, SOUND_BEEP, SOUND_BUMP, SOUND_FINISH, SOUND_GO, SOUND_LAP, SOUND_SCRAPE } from './race.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let race = createRace(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  stageShot(name, race);
  renderer.snapCamera(race);
  const screen = race.state === STATE_FINISHED ? SCREEN_FINISHED : SCREEN_RACE;
  let painted = 0;
  function paint() {
    renderer.draw(race, screen, 0, readBest(), 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let paused = false;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastScrapeAt = 0;
  let finishSaved = false;

  window.addEventListener('keydown', () => audio.unlock());
  canvas.addEventListener('pointerdown', () => audio.unlock());

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    race.reset();
    finishSaved = false;
    paused = false;
    screen = SCREEN_RACE;
    announce('Countdown. Three laps.');
  }

  function toTitle() {
    race = createRace(Math.floor(Math.random() * 4294967296));
    screen = SCREEN_TITLE;
    paused = false;
    announce('Cinder Lap. Press Enter to race.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startRace();
      return;
    }
    if (screen === SCREEN_FINISHED) {
      if (actions & ACTION_RESTART) startRace();
      else if (actions & ACTION_CONFIRM) toTitle();
      return;
    }
    if (paused) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        paused = false;
        announce('Racing.');
      }
      return;
    }
    if (actions & ACTION_PAUSE && race.state === STATE_RACING) {
      paused = true;
      announce('Paused.');
    }
  }

  function playSounds(events) {
    if (events & SOUND_BEEP) audio.beep();
    if (events & SOUND_GO) audio.go();
    if (events & SOUND_LAP) audio.lap();
    if (events & SOUND_FINISH) audio.finish();
    if (events & SOUND_BUMP) audio.bump();
    if (events & SOUND_SCRAPE) {
      const now = performance.now();
      if (now - lastScrapeAt > 130) {
        lastScrapeAt = now;
        audio.scrape();
      }
    }
  }

  function frame(nowMs) {
    requestAnimationFrame(frame);
    const dt = Math.min((nowMs - last) / 1000, MAX_FRAME);
    last = nowMs;
    handleActions();
    let events = 0;
    if (!paused && screen !== SCREEN_TITLE) {
      accumulator += dt;
      while (accumulator >= STEP) {
        race.step(input.drive());
        events |= race.soundEvents;
        accumulator -= STEP;
        if (race.state === STATE_FINISHED && screen === SCREEN_RACE) {
          screen = SCREEN_FINISHED;
          const mine = race.results.find((r) => r.isPlayer);
          if (mine && mine.total !== null && !finishSaved) {
            finishSaved = true;
            if (best === 0 || mine.total < best) {
              best = mine.total;
              saveBest(best);
            }
          }
          announce(`Finished. Position ${mine ? mine.position : '—'} of 4.`);
        }
      }
    } else {
      accumulator = 0;
    }
    playSounds(events);
    audio.update(race.player, screen === SCREEN_RACE && !paused);
    const shown = paused ? SCREEN_PAUSED : screen;
    renderer.draw(race, shown, nowMs / 1000, best, dt);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE && race.state === STATE_RACING && !paused) {
      paused = true;
      announce('Paused.');
    }
  });

  announce('Cinder Lap. Press Enter to race.');
  requestAnimationFrame(frame);
}

// A small handle for automated play-tests: read the race, flip the autopilot.
window.__game = {
  get race() {
    return race;
  },
  state() {
    return {
      raceState: race.state,
      raceTime: race.raceTime,
      playerLap: race.player.lap,
      playerPosition: race.player.position ?? null,
      playerFinished: race.player.finished,
      playerSpeed: Math.hypot(race.player.vx, race.player.vy),
    };
  },
  setAutopilot(on) {
    race.autopilot = !!on;
  },
  press(code) {
    window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  },
};

if (shot) runShot(shot);
else runGame();
