// The short-lived dressing that makes speed and contact visible without sound:
// sparks off the barrier, tyre smoke in a drift, dust on the ash, streaks at full
// speed — plus the skid marks that stay on the road after a slide. All particles
// live in world space and come from the race's seeded random source, so a staged
// scene renders the same frame every time.
import { WORLD } from './config.js';

const MAX_PARTICLES = 420;

export const P_SPARK = 0;
export const P_SMOKE = 1;
export const P_DUST = 2;
export const P_STREAK = 3;

export function createParticles(rng) {
  const pool = [];
  const marks = document.createElement('canvas');
  marks.width = WORLD.width;
  marks.height = WORLD.height;
  const marksCtx = marks.getContext('2d');

  function spawn(kind, x, y, vx, vy, life, size) {
    if (pool.length >= MAX_PARTICLES) pool.shift();
    pool.push({ kind, x, y, vx, vy, life, maxLife: life, size });
  }

  return {
    marksCanvas: marks,

    /** A burst of orange sparks where metal meets rock. */
    sparks(x, y, count, baseAngle) {
      for (let i = 0; i < count; i += 1) {
        const a = baseAngle + rng.range(-0.9, 0.9);
        const speed = rng.range(120, 420);
        spawn(P_SPARK, x, y, Math.cos(a) * speed, Math.sin(a) * speed, rng.range(0.15, 0.45), rng.range(1.5, 3));
      }
    },

    /** A puff of pale tyre smoke at a sliding wheel. */
    smoke(x, y) {
      spawn(P_SMOKE, x, y, rng.range(-14, 14), rng.range(-20, -4), rng.range(0.5, 0.95), rng.range(6, 11));
    },

    /** Ash kicked up by a wheel running wide. */
    dust(x, y) {
      spawn(P_DUST, x, y, rng.range(-24, 24), rng.range(-24, 24), rng.range(0.4, 0.8), rng.range(5, 10));
    },

    /** A speed streak streaming past a car at near top speed. */
    streak(x, y, angle) {
      const back = angle + Math.PI + rng.range(-0.3, 0.3);
      const dist = rng.range(30, 90);
      spawn(P_STREAK, x + Math.cos(back) * dist, y + Math.sin(back) * dist, Math.cos(angle) * -60, Math.sin(angle) * -60, rng.range(0.12, 0.22), rng.range(16, 34));
    },

    /** Lay a skid mark segment between two world points. */
    skid(x0, y0, x1, y1) {
      marksCtx.strokeStyle = 'rgba(12, 12, 14, 0.34)';
      marksCtx.lineWidth = 5;
      marksCtx.lineCap = 'round';
      marksCtx.beginPath();
      marksCtx.moveTo(x0, y0);
      marksCtx.lineTo(x1, y1);
      marksCtx.stroke();
    },

    update(dt) {
      for (let i = pool.length - 1; i >= 0; i -= 1) {
        const p = pool[i];
        p.life -= dt;
        if (p.life <= 0) {
          pool.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === P_SPARK) {
          p.vx *= 0.92;
          p.vy = p.vy * 0.92 + 500 * dt; // sparks fall
        } else if (p.kind === P_SMOKE) {
          p.size += 16 * dt;
          p.vx *= 0.98;
          p.vy *= 0.98;
        }
      }
    },

    /** Draw every live particle (the caller has the world transform applied). */
    draw(ctx) {
      for (const p of pool) {
        const f = p.life / p.maxLife;
        if (p.kind === P_SPARK) {
          ctx.strokeStyle = `rgba(255, ${140 + Math.floor(100 * f)}, 40, ${f})`;
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
        } else if (p.kind === P_SMOKE) {
          ctx.fillStyle = `rgba(225, 222, 214, ${0.26 * f})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === P_DUST) {
          ctx.fillStyle = `rgba(168, 158, 138, ${0.3 * f})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = `rgba(255,255,255,${0.30 * f})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - Math.cos(Math.atan2(p.vy, p.vx)) * -p.size, p.y - Math.sin(Math.atan2(p.vy, p.vx)) * -p.size);
          ctx.stroke();
        }
      }
    },

    clear() {
      pool.length = 0;
      marksCtx.clearRect(0, 0, marks.width, marks.height);
    },
  };
}
