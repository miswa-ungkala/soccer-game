// Synthesised WebAudio effects: no audio files, no network. Every sound is a short
// oscillator or filtered-noise envelope built on first use. Nothing here is needed for the
// game to run; a browser without audio just stays silent.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (!context) {
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        context = new Ctor();
      } catch {
        return null;
      }
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  function tone(freq, endFreq, seconds, type, volume, delay) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise(seconds, volume, cutoff, delay) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t0);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** Boot / kick thump. */
    kick() {
      tone(150, 55, 0.12, 'sine', 0.3);
    },
    pass() {
      tone(520, 380, 0.07, 'triangle', 0.16);
    },
    shoot() {
      noise(0.14, 0.22, 2400);
      tone(220, 90, 0.14, 'sawtooth', 0.1);
    },
    bounce() {
      tone(180, 120, 0.06, 'sine', 0.12);
    },
    save() {
      tone(660, 660, 0.09, 'square', 0.12);
      tone(880, 880, 0.12, 'square', 0.12, 0.09);
    },
    goal() {
      noise(0.9, 0.3, 3200);
      tone(523, 523, 0.18, 'triangle', 0.18);
      tone(659, 659, 0.18, 'triangle', 0.18, 0.12);
      tone(784, 784, 0.3, 'triangle', 0.2, 0.24);
    },
    /** The referee's whistle: two short blasts for kickoff, one long one for full time. */
    whistle(long) {
      tone(2350, 2250, long ? 0.7 : 0.16, 'square', 0.07);
      if (!long) tone(2350, 2250, 0.16, 'square', 0.07, 0.22);
    },
  };
}
