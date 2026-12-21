import { describe, expect, it } from "vitest";
import { canWin, generatePuzzle, isSolved, solvePuzzle } from "./engine";

const CAPACITY = 4;

/** Repeatable random numbers, so a failure can be looked at again. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("dealing", () => {
  for (const extraTubes of [1, 2, 3, 4]) {
    it(`deals puzzles that can be won with ${extraTubes} empty tube(s), at every number of colors`, () => {
      for (let colors = 2; colors <= 10; colors++) {
        for (let seed = 1; seed <= 6; seed++) {
          const tubes = generatePuzzle(colors, extraTubes, CAPACITY, seeded(seed * 100 + colors));
          const label = `${colors} colors, seed ${seed}`;
          expect(canWin(tubes, CAPACITY), label).toBe(true);
          expect(isSolved(tubes, CAPACITY), label).toBe(false);

          expect(tubes.length, label).toBe(colors + extraTubes);
          expect(tubes.filter((t) => t.length === 0).length, label).toBe(extraTubes);
          const counts = Array.from({ length: colors }, (_, c) => tubes.flat().filter((b) => b === c).length);
          expect(counts, label).toEqual(Array(colors).fill(CAPACITY));
        }
      }
    });
  }

  it("mixes the colors well even on the tightest setup", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const tubes = generatePuzzle(10, 1, CAPACITY, seeded(seed));
      const touching = tubes.reduce((n, t) => n + t.filter((b, i) => i > 0 && b === t[i - 1]).length, 0);
      // 30 neighbouring pairs in all; a sorted board has 30 matching ones.
      expect(touching).toBeLessThan(15);
    }
  });
});

describe("solving", () => {
  it("knows an impossible puzzle when it sees one", () => {
    // Both tubes are full, no tops match, and there is nowhere to pour.
    const stuck = [
      [0, 1, 0, 1],
      [1, 0, 1, 0],
    ];
    expect(canWin(stuck, CAPACITY)).toBe(false);
    expect(solvePuzzle(stuck, CAPACITY)).toBeNull();
  });

  it("finds the fewest moves", () => {
    expect(solvePuzzle([[0, 0, 0, 0], []], CAPACITY)).toBe(0);
    expect(solvePuzzle([[0, 0, 0], [0]], CAPACITY)).toBe(1);
    expect(solvePuzzle([[0, 0, 1, 1], [1, 1, 0, 0], []], CAPACITY)).toBe(3);
  });
});
