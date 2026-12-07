// Kampung Kick v2 — all sound is synthesised with WebAudio, so the game
// ships no audio files at all. A kick is a falling sine thump, a whistle is
// a warbling square wave, a goal is a burst of filtered noise (the crowd).
// Audio starts only after a user gesture; M toggles mute.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = AC ? new AC() : null;
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freqFrom, freqTo, seconds, type, gain) {
    const ac = ensure();
    if (!ac || muted) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t + seconds);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g).connect(ac.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  function noise(seconds, gain) {
    const ac = ensure();
    if (!ac || muted) return;
    const len = Math.floor(ac.sampleRate * seconds);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const g = ac.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(ac.destination);
    src.start();
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    kick() {
      tone(150, 55, 0.09, 'sine', 0.5);
    },
    pass() {
      tone(220, 140, 0.06, 'sine', 0.25);
    },
    whistle(long) {
      tone(2300, 2100, long ? 0.7 : 0.35, 'square', 0.12);
      if (long) setTimeout(() => tone(2300, 2100, 0.5, 'square', 0.12), 750);
    },
    goal() {
      noise(1.4, 0.5);
      tone(523, 523, 0.12, 'triangle', 0.2);
      setTimeout(() => tone(659, 659, 0.12, 'triangle', 0.2), 130);
      setTimeout(() => tone(784, 784, 0.25, 'triangle', 0.25), 260);
    },
    click() {
      tone(660, 660, 0.05, 'triangle', 0.15);
    },
  };
}
