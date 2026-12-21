// ─── Catnap Quilt: tiny WebAudio synth (no audio files) ──────────────────────

let ctx: AudioContext | null = null;
let muted = false;

export function unlockAudio() {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
}

export function setMuted(m: boolean) {
  muted = m;
}

function tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.08, slide = 1, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  stitch: () => tone(420, 0.05, "triangle", 0.05, 0.8),
  unpick: () => tone(300, 0.06, "sine", 0.05, 0.8),
  /** A small "mrrp": up, then down. */
  mew: () => {
    tone(520, 0.11, "triangle", 0.08, 1.7);
    tone(880, 0.16, "triangle", 0.07, 0.65, 0.1);
  },
  grumpy: () => tone(330, 0.24, "sawtooth", 0.035, 0.6),
  hint: () => tone(700, 0.14, "sine", 0.06, 1.3),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.28, "triangle", 0.08, 0.95, i * 0.16)),
  /** A lullaby ending. */
  win: () =>
    [523, 659, 784, 659, 1047].forEach((f, i) => tone(f, 0.34, "sine", 0.09, 1, i * 0.15)),
};
