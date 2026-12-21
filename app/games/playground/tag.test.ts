import { describe, expect, it } from "vitest";
import { mulberry32 } from "~/games/towerdefense/art";
import { randomLook } from "./engine";
import {
  FIELD_H,
  FIELD_W,
  IT_PAUSE_MS,
  newTag,
  playerIsIt,
  runner,
  stepTag,
  TAG_MAX_SMILES,
  towardPoint,
  type TagState,
} from "./tag";

const kid = (name: string) => ({ name, look: randomLook() });
const game = (r = mulberry32(3)) => newTag(kid("Me"), [kid("A"), kid("B"), kid("C")], r);
const run = (s: TagState, ms: number, input: (s: TagState) => { dx: number; dy: number } | null, r = mulberry32(9)) => {
  const all = [];
  for (let t = 0; t < ms; t += 16) all.push(...stepTag(s, 16, input(s), r));
  return all;
};

describe("tag", () => {
  it("starts with a computer kid as it, who waits before chasing", () => {
    const s = game();
    expect(s.runners).toHaveLength(4);
    expect(playerIsIt(s)).toBe(false);
    const it0 = { ...runner(s, s.it) };
    run(s, IT_PAUSE_MS - 100, () => null);
    expect(Math.hypot(runner(s, s.it).x - it0.x, runner(s, s.it).y - it0.y)).toBeLessThan(0.05);
  });

  it("standing still gets you caught, and then you're it with no penalty", () => {
    const s = game();
    const events = run(s, 20_000, () => null);
    expect(events.some((e) => e.kind === "caught")).toBe(true);
    expect(s.caught).toBeGreaterThan(0);
    expect(s.smiles).toBeGreaterThanOrEqual(0);
  });

  it("chasing the nearest kid always ends in a tag", () => {
    const s = game();
    s.it = 0; // the player is it
    s.itPause = 0;
    const chase = (st: TagState) => {
      const me = runner(st, 0);
      const others = st.runners.filter((r) => !r.player && !(st.safe && st.safe.id === r.id));
      const near = others.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
      return playerIsIt(st) ? towardPoint(st, near.x, near.y) : null;
    };
    const events = run(s, 30_000, chase);
    expect(events.some((e) => e.kind === "tagged")).toBe(true);
    expect(s.tags).toBeGreaterThan(0);
  });

  it("keeps everyone on the field and caps the smiles", () => {
    const s = game();
    run(s, 60_000, (st) => ({ dx: Math.sin(st.time / 900), dy: Math.cos(st.time / 1300) }));
    for (const r of s.runners) {
      expect(r.x).toBeGreaterThan(0);
      expect(r.x).toBeLessThan(FIELD_W);
      expect(r.y).toBeGreaterThan(0);
      expect(r.y).toBeLessThan(FIELD_H);
    }
    s.smiles = TAG_MAX_SMILES - 1;
    s.it = 0;
    s.itPause = 0;
    const other = s.runners[1];
    other.x = runner(s, 0).x;
    other.y = runner(s, 0).y;
    s.safe = null;
    stepTag(s, 16, null);
    expect(s.smiles).toBe(TAG_MAX_SMILES);
  });
});
