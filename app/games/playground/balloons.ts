// ─── Playground Pals: "Balloon Bunch" mini game (pure logic, no DOM) ─────────
// Kids at the balloon cart show a bunch they'd like. The player picks a shape
// and taps colors to add balloons, then ties the bunch. Order doesn't matter.

export type BalloonColor = "red" | "orange" | "yellow" | "green" | "blue" | "purple";
export type BalloonShape = "round" | "heart" | "star";

export const BALLOON_COLORS: { id: BalloonColor; name: string; hex: string }[] = [
  { id: "red", name: "Red", hex: "#ef4444" },
  { id: "orange", name: "Orange", hex: "#f97316" },
  { id: "yellow", name: "Yellow", hex: "#facc15" },
  { id: "green", name: "Green", hex: "#22c55e" },
  { id: "blue", name: "Blue", hex: "#3b82f6" },
  { id: "purple", name: "Purple", hex: "#a855f7" },
];
export const BALLOON_HEX = Object.fromEntries(BALLOON_COLORS.map((c) => [c.id, c.hex])) as Record<BalloonColor, string>;
export const BALLOON_SHAPES: { id: BalloonShape; name: string }[] = [
  { id: "round", name: "Round" },
  { id: "heart", name: "Heart" },
  { id: "star", name: "Star" },
];

export interface Balloon {
  color: BalloonColor;
  shape: BalloonShape;
}

export const MAX_BALLOONS = 5;

/** The n-th bunch of a visit. Round balloons first, then hearts and stars. */
export function makeBunch(n: number, rand: () => number = Math.random): Balloon[] {
  const most = n < 1 ? 1 : n < 3 ? 2 : n < 5 ? 3 : 4;
  const count = Math.max(1, most - (rand() < 0.4 ? 1 : 0));
  const shapes: BalloonShape[] = n < 2 ? ["round"] : n < 4 ? ["round", "heart"] : ["round", "heart", "star"];
  const out: Balloon[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      color: BALLOON_COLORS[Math.floor(rand() * BALLOON_COLORS.length)].id,
      shape: shapes[Math.floor(rand() * shapes.length)],
    });
  }
  return out;
}

const key = (b: Balloon) => `${b.shape}:${b.color}`;

function counts(list: Balloon[]) {
  const m = new Map<string, number>();
  for (const b of list) m.set(key(b), (m.get(key(b)) ?? 0) + 1);
  return m;
}

export function addBalloon(bunch: Balloon[], b: Balloon): Balloon[] {
  return bunch.length >= MAX_BALLOONS ? bunch : [...bunch, b];
}

/** Same balloons in any order. */
export function bunchMatches(want: Balloon[], got: Balloon[]) {
  if (want.length !== got.length) return false;
  const a = counts(want);
  const b = counts(got);
  return [...a].every(([k, v]) => b.get(k) === v);
}

const SHAPE_WORD: Record<BalloonShape, [string, string]> = {
  round: ["round one", "round ones"],
  heart: ["heart", "hearts"],
  star: ["star", "stars"],
};
const colorName = (c: BalloonColor) => c;

/** What's different, in kid-friendly words. */
export function balloonHint(want: Balloon[], got: Balloon[]): string {
  const a = counts(want);
  const b = counts(got);
  for (const [k, v] of a) {
    const have = b.get(k) ?? 0;
    if (have < v) {
      const [shape, color] = k.split(":") as [BalloonShape, BalloonColor];
      const missing = v - have;
      const word = SHAPE_WORD[shape][missing === 1 ? 0 : 1];
      return `I still need ${missing === 1 ? "a" : missing} ${colorName(color)} ${word}!`;
    }
  }
  for (const [k, v] of b) {
    if (v > (a.get(k) ?? 0)) {
      const [shape, color] = k.split(":") as [BalloonShape, BalloonColor];
      return `I didn't ask for a ${colorName(color)} ${SHAPE_WORD[shape][0]}.`;
    }
  }
  return "Almost!";
}

export function balloonReward(want: Balloon[], firstTry: boolean, streak: number) {
  const fancy = want.filter((b) => b.shape !== "round").length;
  return 3 + want.length * 2 + fancy + (firstTry ? 2 + Math.min(5, streak) : 0);
}
