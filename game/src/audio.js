// All sound is synthesised with WebAudio — no audio files, nothing to load.
// An engine hum that follows the player's speed, a noise skid, and small beeps
// and clanks for the race's events. The context is created lazily on the first
// key or click (browsers refuse it sooner) and every call is guarded, so a
// muted or audio-less browser simply plays in silence.
import { forwardSpeed } from './cars.js';

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let skidFilter = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      // Skid: looped noise through a bandpass, silent unless a tyre is sliding.
      const noiseLen = ctx.sampleRate;
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 800;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      noise.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function tone(freq, dur, type = 'square', vol = 0.08, when = 0, slideTo = 0) {
    if (!ensure()) return;
    try {
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // A failed beep is silence, never an error.
    }
  }

  return {
    /** Call on any key or click so the context may start. */
    unlock() {
      ensure();
    },
    /** Follow the player's car each frame: engine pitch and skid volume. */
    update(player, racing) {
      if (!ctx || !engineGain) return;
      try {
        const speed = Math.abs(forwardSpeed(player));
        const ratio = Math.min(speed / 600, 1);
        const t = ctx.currentTime;
        engineOsc.frequency.setTargetAtTime(55 + ratio * 165 + (speed > 4 ? 6 * Math.sin(t * 31) : 0), t, 0.05);
        engineOsc2.frequency.setTargetAtTime(28 + ratio * 84, t, 0.05);
        engineGain.gain.setTargetAtTime(racing ? 0.028 + ratio * 0.03 : 0, t, 0.08);
        skidGain.gain.setTargetAtTime(player.drifting && racing ? 0.05 : 0, t, 0.05);
        skidFilter.frequency.setTargetAtTime(600 + ratio * 500, t, 0.05);
      } catch {
        // Silence is fine.
      }
    },
    beep() {
      tone(440, 0.14, 'square', 0.07);
    },
    go() {
      tone(880, 0.34, 'square', 0.09);
    },
    lap() {
      tone(660, 0.09, 'triangle', 0.07);
      tone(990, 0.12, 'triangle', 0.06, 0.09);
    },
    scrape() {
      tone(150, 0.08, 'sawtooth', 0.05, 0, 70);
    },
    bump() {
      tone(110, 0.12, 'square', 0.08, 0, 55);
    },
    finish() {
      tone(523, 0.14, 'triangle', 0.08);
      tone(659, 0.14, 'triangle', 0.08, 0.13);
      tone(784, 0.26, 'triangle', 0.09, 0.26);
    },
  };
}
