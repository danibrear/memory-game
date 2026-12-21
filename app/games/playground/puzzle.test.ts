import { describe, expect, it } from "vitest";
import { mulberry32 } from "~/games/towerdefense/art";
import {
  fits,
  MAX_PUZZLE_LEVEL,
  nextPuzzleLevel,
  puzzleLevel,
  puzzleReward,
  shuffledPieces,
  slotAt,
  startingPuzzleLevel,
} from "./puzzle";

describe("picture puzzle", () => {
  it("starts with 4 pieces and the ladder only gets harder", () => {
    expect(puzzleLevel(0)).toMatchObject({ cols: 2, rows: 2 });
    for (let l = 1; l <= MAX_PUZZLE_LEVEL; l++) {
      const a = puzzleLevel(l - 1);
      const b = puzzleLevel(l);
      const harder = b.cols * b.rows > a.cols * a.rows || b.ghost < a.ghost;
      expect(harder).toBe(true);
      expect(b.cols * b.rows).toBeGreaterThanOrEqual(a.cols * a.rows);
    }
    expect(puzzleLevel(99)).toEqual(puzzleLevel(MAX_PUZZLE_LEVEL));
    expect(puzzleLevel(-3)).toEqual(puzzleLevel(0));
  });

  it("climbs after clean solves and eases off after lots of wrong tries", () => {
    expect(nextPuzzleLevel(0, 4, 0)).toBe(1);
    expect(nextPuzzleLevel(2, 9, 2)).toBe(3);
    expect(nextPuzzleLevel(2, 9, 5)).toBe(2);
    expect(nextPuzzleLevel(2, 9, 9)).toBe(1);
    expect(nextPuzzleLevel(0, 4, 10)).toBe(0);
    expect(nextPuzzleLevel(MAX_PUZZLE_LEVEL, 20, 0)).toBe(MAX_PUZZLE_LEVEL);
    expect([0, 1, 2, 5].map(startingPuzzleLevel)).toEqual([0, 1, 1, 2]);
  });

  it("shuffles every piece in, never already solved", () => {
    const r = mulberry32(1);
    for (let i = 0; i < 30; i++) {
      const p = shuffledPieces({ cols: 2, rows: 2 }, r);
      expect([...p].sort()).toEqual([0, 1, 2, 3]);
      expect(p).not.toEqual([0, 1, 2, 3]);
    }
  });

  it("finds the slot under a drop point", () => {
    const size = { cols: 3, rows: 2 };
    expect(slotAt(size, 300, 200, 10, 10)).toBe(0);
    expect(slotAt(size, 300, 200, 250, 150)).toBe(5);
    expect(slotAt(size, 300, 200, -5, 10)).toBe(-1);
    expect(fits(4, 4)).toBe(true);
    expect(fits(4, 3)).toBe(false);
    expect(puzzleReward({ cols: 3, rows: 3 }, 0)).toBeGreaterThan(puzzleReward({ cols: 2, rows: 2 }, 0));
    expect(puzzleReward({ cols: 2, rows: 2 }, 0)).toBeGreaterThan(puzzleReward({ cols: 2, rows: 2 }, 6));
  });
});
