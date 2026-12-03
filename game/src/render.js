// Everything the player sees: the island from the camera, the cars, and the
// furniture that must stay off the road — lap and position along the top, the
// circuit minimap at the top left, the speedometer at the bottom right — plus
// the countdown lights, the title and the finish table. The world is drawn in
// world coordinates under a camera transform; the HUD is drawn in screen space.
import { FONT, KMH, PALETTE, RACE, VIEW, WORLD } from './config.js';
import { track } from './track.js';
import { createTerrain } from './terrain.js';
import { formatClock, formatTime, STATE_COUNTDOWN, STATE_FINISHED, STATE_RACING, STATE_TITLE } from './race.js';
import { forwardSpeed } from './cars.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const terrain = createTerrain();
  const cam = { x: WORLD.width / 2, y: WORLD.height / 2, zoom: 0.45 };

  function snapCamera(race) {
    const p = race.player;
    cam.x = p.x + Math.cos(p.angle) * 40;
    cam.y = p.y + Math.sin(p.angle) * 40;
    cam.zoom = 1;
    clampCam();
  }

  function clampCam() {
    const hw = VIEW.width / 2 / cam.zoom;
    const hh = VIEW.height / 2 / cam.zoom;
    cam.x = Math.min(Math.max(cam.x, hw), WORLD.width - hw);
    cam.y = Math.min(Math.max(cam.y, hh), WORLD.height - hh);
    if (cam.zoom <= 0.46) {
      cam.x = WORLD.width / 2;
      cam.y = WORLD.height / 2;
    }
  }

  function updateCamera(race, dt) {
    if (race.state === STATE_TITLE) {
      cam.x += (WORLD.width / 2 - cam.x) * Math.min(1, dt * 3);
      cam.y += (WORLD.height / 2 - cam.y) * Math.min(1, dt * 3);
      cam.zoom += (0.45 - cam.zoom) * Math.min(1, dt * 3);
      clampCam();
      return;
    }
    const p = race.player;
    const tx = p.x + Math.cos(p.angle) * 46;
    const ty = p.y + Math.sin(p.angle) * 46;
    const k = Math.min(1, dt * 5.5);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    cam.zoom += (1 - cam.zoom) * Math.min(1, dt * 3);
    clampCam();
  }

  function drawWorld(race) {
    ctx.setTransform(cam.zoom, 0, 0, cam.zoom, VIEW.width / 2 - cam.x * cam.zoom, VIEW.height / 2 - cam.y * cam.zoom);
    ctx.drawImage(terrain, 0, 0);
    ctx.drawImage(race.particles.marksCanvas, 0, 0);
    // Cars in standing order, last place first, so the leader paints on top.
    const sorted = [...race.cars].sort((a, b) => (a.position ?? 4) - (b.position ?? 4)).reverse();
    for (const car of sorted) drawCar(car, car === race.player);
    race.particles.draw(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawCar(car, isPlayer) {
    const { spec } = car;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 25, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#101114';
    const wl = 46 * 0.30;
    const ww = 23 * 0.52;
    ctx.fillRect(8, -ww - 3, 13, 6);
    ctx.fillRect(8, ww - 3, 13, 6);
    ctx.fillRect(-8 - 13, -ww - 3, 13, 6);
    ctx.fillRect(-8 - 13, ww - 3, 13, 6);
    void wl;
    // Body: a polygon whose nose stretches with the spec's nose factor.
    const noseX = 23 + (spec.nose - 0.8) * 10;
    ctx.beginPath();
    ctx.moveTo(noseX, 0);
    ctx.lineTo(10, -11.5);
    ctx.lineTo(-14, -11.5);
    ctx.lineTo(-23, -8.5);
    ctx.lineTo(-23, 8.5);
    ctx.lineTo(-14, 11.5);
    ctx.lineTo(10, 11.5);
    ctx.closePath();
    ctx.fillStyle = spec.colour;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Trim stripe down the middle.
    ctx.fillStyle = spec.trim;
    ctx.fillRect(-16, -2.6, 30, 5.2);
    // Cabin.
    const cabinX = -2 + spec.cabin * 26;
    ctx.fillStyle = '#151a21';
    roundRect(ctx, cabinX - 9, -7.4, 17, 14.8, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(160, 210, 240, 0.5)';
    roundRect(ctx, cabinX - 6.5, -6.4, 6, 12.8, 3);
    ctx.fill();
    // Spoiler.
    if (spec.spoiler === 'wing') {
      ctx.fillStyle = '#17181c';
      ctx.fillRect(-26.5, -12.5, 5, 25);
      ctx.fillStyle = spec.trim;
      ctx.fillRect(-27.5, -12.5, 2.4, 25);
    } else if (spec.spoiler === 'lip') {
      ctx.fillStyle = '#17181c';
      ctx.fillRect(-25.5, -10, 3.4, 20);
    }
    ctx.restore();
    // The player's marker: a small white chevron riding above the car.
    if (isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y - 30);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(-7, -4);
      ctx.lineTo(7, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawMinimap(race) {
    const x = 14;
    const y = 60;
    const w = 224;
    const h = 150;
    panel(x, y, w, h);
    const sx = (px) => x + 10 + (px / WORLD.width) * (w - 20);
    const sy = (py) => y + 10 + (py / WORLD.height) * (h - 20);
    ctx.strokeStyle = 'rgba(242,240,233,0.75)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= track.count; i += 4) {
      const s = track.sample(i % track.count);
      if (i === 0) ctx.moveTo(sx(s.x), sy(s.y));
      else ctx.lineTo(sx(s.x), sy(s.y));
    }
    ctx.stroke();
    // Start tick.
    const s0 = track.sample(0);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(sx(s0.x) - 1.5, sy(s0.y) - 5, 3, 10);
    for (const car of [...race.cars].reverse()) {
      ctx.fillStyle = car.spec.colour;
      ctx.beginPath();
      ctx.arc(sx(car.x), sy(car.y), car === race.player ? 4.6 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      if (car === race.player) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 10px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('CINDER LAP CIRCUIT', x + 10, y + h - 7);
  }

  function drawTopBar(race) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, VIEW.width, 48);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, 48, VIEW.width, 1);
    const p = race.player;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 27px ${FONT}`;
    const lapShown = Math.min(p.lap, RACE.laps);
    ctx.fillText(`LAP ${lapShown}/${RACE.laps}`, 18, 35);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 32px ${FONT}`;
    ctx.fillText(p.finished ? 'FINISHED' : `P${p.position ?? 4}/${RACE.racers}`, VIEW.width / 2, 37);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 21px ${FONT}`;
    ctx.fillText(formatClock(race.raceTime), VIEW.width - 18, 24);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    const best = isFinite(p.bestLap) ? formatTime(p.bestLap) : '--:--.---';
    const last = p.lastLap > 0 ? formatTime(p.lastLap) : '--:--.---';
    ctx.fillText(`BEST ${best}   LAST ${last}`, VIEW.width - 18, 43);
    // Sector split flash, just under the bar.
    if (p.splitFlash > 0) {
      const d = p.splitDelta;
      ctx.textAlign = 'center';
      ctx.font = `800 19px ${FONT}`;
      ctx.fillStyle = d <= 0 ? PALETTE.good : PALETTE.bad;
      ctx.fillText(`SECTOR ${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`, VIEW.width / 2, 72);
    }
  }

  function drawSpeedo(race) {
    const p = race.player;
    const kmh = Math.round(Math.abs(forwardSpeed(p)) * KMH);
    const frac = Math.min(Math.abs(forwardSpeed(p)) / 620, 1);
    // Bar.
    ctx.fillStyle = 'rgba(10,12,18,0.55)';
    roundRect(ctx, VIEW.width - 246, VIEW.height - 66, 222, 12, 6);
    ctx.fill();
    ctx.fillStyle = frac > 0.86 ? PALETTE.bad : PALETTE.accent;
    if (frac > 0.01) {
      roundRect(ctx, VIEW.width - 246, VIEW.height - 66, Math.max(10, 222 * frac), 12, 6);
      ctx.fill();
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 72px ${FONT}`;
    ctx.fillText(String(kmh), VIEW.width - 58, VIEW.height - 78);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText('km/h', VIEW.width - 22, VIEW.height - 78);
    if (p.onAsh && race.state === STATE_RACING) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `800 17px ${FONT}`;
      ctx.fillText('OFF TRACK — ASH', VIEW.width - 24, VIEW.height - 96);
    }
  }

  function drawCountdown(race) {
    const lit = Math.min(3, Math.floor(race.countdownT / (3.2 / 3)) + (race.countdownT > 0.05 ? 1 : 0));
    ctx.fillStyle = 'rgba(5,6,10,0.30)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(VIEW.width / 2 - 118, 92, 236, 92);
    for (let i = 0; i < 3; i += 1) {
      const cx = VIEW.width / 2 + (i - 1) * 68;
      ctx.beginPath();
      ctx.arc(cx, 126, 24, 0, Math.PI * 2);
      ctx.fillStyle = i < lit ? '#e5322d' : 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 21px ${FONT}`;
    ctx.fillText('GET READY', VIEW.width / 2, 172);
  }

  function drawGoAndBanner(race) {
    ctx.textAlign = 'center';
    if (race.goFlash > 0) {
      ctx.fillStyle = PALETTE.good;
      ctx.font = `900 84px ${FONT}`;
      ctx.fillText('GO!', VIEW.width / 2, 190);
    } else if (race.bannerT > 0 && race.banner) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `900 56px ${FONT}`;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 12;
      ctx.fillText(race.banner, VIEW.width / 2, 150);
      ctx.shadowBlur = 0;
    }
  }

  function drawTitle(race, now) {
    ctx.fillStyle = 'rgba(6,8,14,0.52)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `900 96px ${FONT}`;
    ctx.fillText('CINDER LAP', VIEW.width / 2, 208);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 25px ${FONT}`;
    ctx.fillText('Three laps around a live volcano. Brake early, or eat ash.', VIEW.width / 2, 252);
    // The field, as legend chips.
    const names = race.cars.map((c) => c.spec);
    const chipW = 218;
    const total = names.length * chipW + (names.length - 1) * 14;
    names.forEach((spec, i) => {
      const x = VIEW.width / 2 - total / 2 + i * (chipW + 14);
      panel(x, 300, chipW, 54);
      ctx.fillStyle = spec.colour;
      roundRect(ctx, x + 14, 318, 34, 18, 5);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 16px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(spec.name, x + 58, 333);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 12px ${FONT}`;
      ctx.fillText(spec.car, x + 58, 349);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText('Drive: WASD or arrow keys · Brake into the hairpin · P pauses', VIEW.width / 2, 428);
    if (Math.floor(now * 1.6) % 2 === 0) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `800 30px ${FONT}`;
      ctx.fillText('PRESS ENTER TO RACE', VIEW.width / 2, 492);
    }
    void race;
  }

  function drawFinish(race, bestTotal) {
    ctx.fillStyle = 'rgba(5,6,10,0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 620;
    const h = 452;
    const x = VIEW.width / 2 - w / 2;
    const y = 118;
    panel(x, y, w, h);
    // Chequered strip.
    const cell = 15.5;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < Math.floor(w / cell); c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f2f0e9' : '#17181c';
        ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
      }
    }
    const mine = race.results.find((r) => r.isPlayer);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 44px ${FONT}`;
    ctx.fillText('FINISH', VIEW.width / 2, y + 84);
    if (mine) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `900 64px ${FONT}`;
      ctx.fillText(`P${mine.position}`, VIEW.width / 2, y + 148);
    }
    // Table.
    ctx.font = `700 14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('POS', x + 34, y + 186);
    ctx.fillText('DRIVER', x + 92, y + 186);
    ctx.textAlign = 'right';
    ctx.fillText('TIME', x + w - 170, y + 186);
    ctx.fillText('BEST LAP', x + w - 34, y + 186);
    race.results.forEach((row, i) => {
      const ry = y + 222 + i * 40;
      if (row.isPlayer) {
        ctx.fillStyle = 'rgba(255,176,58,0.16)';
        roundRect(ctx, x + 18, ry - 24, w - 36, 34, 7);
        ctx.fill();
      }
      ctx.fillStyle = row.colour;
      roundRect(ctx, x + 30, ry - 17, 12, 12, 3);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 19px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(String(row.position), x + 52, ry);
      ctx.fillText(row.name, x + 92, ry);
      ctx.font = `700 18px ${FONT}`;
      ctx.textAlign = 'right';
      const timeText = row.total === null ? 'DNF' : row.gap <= 0.001 ? formatTime(row.total) : `+${row.gap.toFixed(3)}`;
      ctx.fillText(timeText, x + w - 170, ry);
      ctx.fillText(row.bestLap === null ? '--:--.---' : formatTime(row.bestLap), x + w - 34, ry);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 16px ${FONT}`;
    const totalText = mine && mine.total !== null ? formatTime(mine.total) : '--:--.---';
    const newBest = mine && mine.total !== null && (bestTotal === 0 || mine.total <= bestTotal);
    ctx.fillText(`Your total ${totalText}${newBest ? ' · NEW BEST!' : ''}`, VIEW.width / 2, y + h - 52);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 19px ${FONT}`;
    ctx.fillText('Press R to race again · Enter for the title', VIEW.width / 2, y + h - 22);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(5,6,10,0.5)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 54px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = `600 19px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P or Enter to keep racing', VIEW.width / 2, VIEW.height / 2 + 36);
  }

  /**
   * Draw the whole frame. `screen` is the main loop's screen (title/race/paused/
   * finished); `now` is seconds, for the title's blink; `bestTotal` the stored
   * best total time (0 when none).
   */
  function draw(race, screen, now, bestTotal, dt) {
    if (dt !== undefined) updateCamera(race, dt);
    drawWorld(race);
    if (screen === SCREEN_TITLE) {
      drawTitle(race, now);
      return;
    }
    drawTopBar(race);
    drawMinimap(race);
    drawSpeedo(race);
    if (race.state === STATE_COUNTDOWN) drawCountdown(race);
    if (race.state === STATE_RACING || race.state === STATE_FINISHED) drawGoAndBanner(race);
    if (screen === SCREEN_FINISHED) drawFinish(race, bestTotal);
    if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw, snapCamera, updateCamera };
}
