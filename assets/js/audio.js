/**
 * Tactical Audio Feedback Synthesizer (Web Audio API, zero external assets)
 * Respects Storage.getSettings().soundEffects.
 */
const TacticalAudio = (() => {
  let ctx = null;

  function getContext() {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function isEnabled() {
    if (typeof Storage !== 'undefined' && Storage.getSettings) {
      return Storage.getSettings().soundEffects !== false;
    }
    return true;
  }

  function tone(freq, durationMs, type = 'sine', gainVal = 0.08, delaySec = 0) {
    if (!isEnabled()) return;
    const ac = getContext();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const start = ac.currentTime + delaySec;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(start);
      osc.stop(start + durationMs / 1000 + 0.02);
    } catch (e) {
      // ignore audio autoplay restrictions
    }
  }

  return {
    playCorrect() {
      tone(660, 90, 'triangle', 0.07, 0);
      tone(880, 120, 'triangle', 0.07, 0.08);
    },
    playWrong() {
      tone(220, 140, 'sawtooth', 0.06, 0);
      tone(175, 180, 'sawtooth', 0.06, 0.11);
    },
    playWarning() {
      tone(780, 100, 'square', 0.05, 0);
      tone(780, 100, 'square', 0.05, 0.16);
    },
    playPass() {
      tone(523.25, 100, 'triangle', 0.07, 0);
      tone(659.25, 100, 'triangle', 0.07, 0.1);
      tone(783.99, 180, 'triangle', 0.08, 0.2);
    },
    playFlip() {
      tone(480, 50, 'sine', 0.04, 0);
    }
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TacticalAudio;
}
if (typeof globalThis !== 'undefined') {
  globalThis.TacticalAudio = TacticalAudio;
}
