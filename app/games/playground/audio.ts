// ─── Playground Pals: tiny WebAudio synth (no audio files) ───────────────────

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

function tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.08, slide = 0, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  place: () => {
    tone(260, 0.08, "triangle", 0.1, 1.8);
    tone(520, 0.1, "sine", 0.06, 1.2, 0.06);
  },
  remove: () => tone(420, 0.16, "triangle", 0.08, 0.5),
  path: () => tone(700 + Math.random() * 120, 0.04, "sine", 0.04),
  nope: () => tone(180, 0.16, "square", 0.04, 0.7),
  /** A happy little "yay" when a kid finishes playing. */
  smile: () => {
    const base = 880 + Math.random() * 220;
    tone(base, 0.07, "sine", 0.035, 1.25);
    tone(base * 1.5, 0.08, "sine", 0.03, 1.1, 0.06);
  },
  hello: () => [523, 784].forEach((f, i) => tone(f, 0.12, "triangle", 0.06, 1, i * 0.09)),
  unlock: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, "triangle", 0.09, 1, i * 0.1)),
  tap: () => tone(600, 0.05, "sine", 0.05, 1.3),
  /** A soft plop as a scoop lands on the cone. */
  scoop: () => {
    tone(320 + Math.random() * 60, 0.09, "sine", 0.09, 0.55);
    tone(900, 0.04, "triangle", 0.03, 1.4, 0.05);
  },
  /** Ding-ding! A cone handed over. */
  serve: () => [1047, 1319, 1568].forEach((f, i) => tone(f, 0.16, "triangle", 0.06, 1, i * 0.07)),
  /** A squeaky puff as a balloon fills up. */
  balloon: () => tone(380 + Math.random() * 80, 0.22, "triangle", 0.05, 2.1),
  pop: () => tone(900, 0.06, "square", 0.04, 0.3),
  /** A soft card flip. */
  flip: () => tone(500, 0.06, "triangle", 0.05, 1.5),
  /** A gentle "uh oh" when a kid loses their toys. */
  lost: () => [659, 587, 523].forEach((f, i) => tone(f, 0.16, "sine", 0.05, 1, i * 0.14)),
  /** Tag! A quick bright boop. */
  tag: () => [784, 1175].forEach((f, i) => tone(f, 0.1, "triangle", 0.07, 1.1, i * 0.06)),
  /** Caught: a playful slide down, never a sad buzz. */
  caught: () => tone(700, 0.22, "sine", 0.06, 0.6),
  /** A whistly tune for the balloon cart (an original jingle). */
  cart: () =>
    [523, 659, 784, 1047, 988, 784, 880, 1047].forEach((f, i) => tone(f, 0.14, "sine", 0.045, 1, i * 0.13)),
  /** The truck's little music-box tune as it pulls up (an original jingle). */
  truck: () =>
    [784, 659, 784, 880, 784, 659, 523, 587, 659].forEach((f, i) =>
      tone(f, 0.18, "triangle", 0.045, 1, i * 0.16),
    ),
};
