import { describe, expect, it } from "vitest";
import { CAT, CROSS, EMPTY, getHint, type Mark } from "./hints";
import {
  clashes,
  clashingCats,
  dealQuilt,
  findSolutions,
  hasClearStart,
  isConnected,
  isSolved,
  MIN_SIZE_FOR_LEVELS,
  rate,
  seededRng,
  solveByLogic,
  type Difficulty,
  type Puzzle,
} from "./puzzle";

const LEVELS: Difficulty[] = ["easy", "medium", "hard"];

/** Fewer of the big ones: they take longer to sew. */
const COUNTS: Record<number, number> = { 3: 25, 4: 25, 5: 25, 6: 25, 7: 15, 8: 10, 9: 5, 10: 2 };
const quilts: Puzzle[] = Object.entries(COUNTS).flatMap(([n, count]) =>
  (Number(n) < MIN_SIZE_FOR_LEVELS ? LEVELS.slice(0, 1) : LEVELS).flatMap((level, i) => {
    const rng = seededRng(Number(n) * 100 + i);
    return Array.from({ length: count }, () => dealQuilt(Number(n), level, rng));
  }),
);

describe("rules", () => {
  // A 4×4 cut into four 2×2 patches.
  const shape = { n: 4, regions: [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3] };

  it("spots cats sharing a row, column or patch, or touching at a corner", () => {
    expect(clashes(shape, 0, 3)).toBe(true); // row
    expect(clashes(shape, 0, 12)).toBe(true); // column
    expect(clashes(shape, 0, 5)).toBe(true); // patch
    expect(clashes(shape, 5, 10)).toBe(true); // corner
    expect(clashes(shape, 1, 7)).toBe(false);
  });

  it("knows a finished quilt from an unfinished or broken one", () => {
    expect(isSolved(shape, [1, 7, 8, 14])).toBe(true);
    expect(isSolved(shape, [1, 7, 8])).toBe(false);
    expect(isSolved(shape, [1, 7, 8, 13])).toBe(false);
    expect([...clashingCats(shape, [1, 7, 8, 13])].sort()).toContain(13);
  });
});

describe("dealt quilts", () => {
  it("have exactly one answer, and it is the stored one", () => {
    for (const q of quilts) {
      expect(findSolutions(q, 2)).toEqual([q.solution]);
      expect(isSolved(q, q.solution)).toBe(true);
    }
  });

  it("have one connected patch per cat, in varied sizes", () => {
    for (const q of quilts) {
      const sizes = Array.from({ length: q.n }, (_, p) => q.regions.filter((r) => r === p).length);
      for (let p = 0; p < q.n; p++) expect(isConnected(q.n, q.regions, p)).toBe(true);
      if (q.n > 3) expect(new Set(sizes).size).toBeGreaterThan(1);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(q.n * 2.4);
    }
  });

  it("start clearly and can be finished by logic at the promised difficulty", () => {
    for (const q of quilts) {
      expect(hasClearStart(q)).toBe(true);
      const solved = solveByLogic(q);
      expect(solved?.cats).toEqual(q.solution);
      expect(rate(solved!.steps)).toBe(q.difficulty);
    }
  });
});

describe("the 3×3", () => {
  it("lets cats touch at a corner, because three can't fit otherwise", () => {
    const shape = { n: 3, regions: [0, 0, 0, 1, 1, 1, 2, 2, 2] };
    expect(clashes(shape, 0, 4)).toBe(false);
    expect(clashes(shape, 0, 1)).toBe(true);
    expect(clashes({ n: 4, regions: [...Array(16).keys()] }, 0, 5)).toBe(true);
  });
});

describe("hints", () => {
  it.each([true, false])("lead to the answer without ever being wrong (auto X: %s)", (auto) => {
    for (const q of quilts) {
      const board = new Array<Mark>(q.n * q.n).fill(EMPTY);
      for (let i = 0; i < 400; i++) {
        const hint = getHint(q, board, auto);
        if (!hint) break;
        expect(hint.targets.length).toBeGreaterThan(0);
        for (const cell of hint.targets) {
          expect(q.solution.includes(cell)).toBe(hint.action === CAT);
          expect(board[cell]).toBe(EMPTY);
          board[cell] = hint.action;
        }
      }
      expect(board.flatMap((m, i) => (m === CAT ? [i] : []))).toEqual(q.solution);
    }
  });

  it("point out a misplaced cross before anything else", () => {
    const q = quilts[0];
    const board = new Array<Mark>(q.n * q.n).fill(EMPTY);
    board[q.solution[1]] = CROSS;
    expect(getHint(q, board)).toMatchObject({ targets: [q.solution[1]], action: EMPTY });
  });
});
