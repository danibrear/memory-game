import { describe, expect, it } from "vitest";
import { mulberry32 } from "~/games/towerdefense/art";
import { fits, puzzleReward, puzzleSize, shuffledPieces, slotAt } from "./puzzle";

describe("picture puzzle", () => {
  it("starts with 4 pieces and grows to 9", () => {
    expect(puzzleSize(0)).toEqual({ cols: 2, rows: 2 });
    expect(puzzleSize(1)).toEqual({ cols: 3, rows: 2 });
    expect(puzzleSize(5)).toEqual({ cols: 3, rows: 3 });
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
