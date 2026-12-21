// ─── Playground Pals: "Picture Puzzle" (pure logic, no DOM) ─────────────────
// The mail carrier brings a postcard of the player's own park, cut into
// pieces. Drag (or tap, then tap a spot) each piece into place.

export interface PuzzleSize {
  cols: number;
  rows: number;
}

/** One step on the puzzle ladder: how it's cut, and how strong the faint
 * picture on the board is (the "ghost" that shows where pieces go). */
export interface PuzzleLevel extends PuzzleSize {
  ghost: number;
}

/**
 * The ladder, easiest first. A clean solve climbs one step and a puzzle with
 * lots of wrong tries steps back down, so it settles where she is having fun.
 * Later steps first fade the ghost picture, then add pieces.
 */
export const PUZZLE_LEVELS: readonly PuzzleLevel[] = [
  { cols: 2, rows: 2, ghost: 0.22 },
  { cols: 3, rows: 2, ghost: 0.22 },
  { cols: 3, rows: 3, ghost: 0.2 },
  { cols: 4, rows: 3, ghost: 0.2 },
  { cols: 4, rows: 3, ghost: 0.1 },
  { cols: 4, rows: 4, ghost: 0.1 },
  { cols: 5, rows: 4, ghost: 0.1 },
  { cols: 5, rows: 4, ghost: 0 },
];
export const MAX_PUZZLE_LEVEL = PUZZLE_LEVELS.length - 1;

export const clampPuzzleLevel = (level: number) => Math.max(0, Math.min(MAX_PUZZLE_LEVEL, Math.round(level) || 0));
export const puzzleLevel = (level: number): PuzzleLevel => PUZZLE_LEVELS[clampPuzzleLevel(level)];

/** Where older saves (from before the ladder) pick up: 4, then 6, then 9 pieces. */
export const startingPuzzleLevel = (done: number) => (done < 1 ? 0 : done < 3 ? 1 : 2);

/**
 * The next step after a solved puzzle. Up when she made only a few wrong tries
 * (about one for every four pieces), down when wrong tries matched the number
 * of pieces, otherwise it stays.
 */
export function nextPuzzleLevel(level: number, pieces: number, misses: number) {
  if (misses <= Math.floor(pieces / 4)) return clampPuzzleLevel(level + 1);
  if (misses >= pieces) return clampPuzzleLevel(level - 1);
  return clampPuzzleLevel(level);
}

/** Wrong tries in a row with one piece before its spot starts to glow. */
export const HINT_AFTER_MISSES = 2;

/** Piece ids are their home slot (row-major). Returns them in a shuffled tray order. */
export function shuffledPieces(size: PuzzleSize, rand: () => number = Math.random): number[] {
  const n = size.cols * size.rows;
  const ids = Array.from({ length: n }, (_, i) => i);
  // Shuffle until it doesn't look already solved.
  do {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
  } while (n > 1 && ids.every((v, i) => v === i));
  return ids;
}

/** Which slot a point lands in (board-relative pixels), or -1 off the board. */
export function slotAt(size: PuzzleSize, boardW: number, boardH: number, x: number, y: number) {
  if (x < 0 || y < 0 || x >= boardW || y >= boardH) return -1;
  const c = Math.floor((x / boardW) * size.cols);
  const r = Math.floor((y / boardH) * size.rows);
  return r * size.cols + c;
}

export const fits = (piece: number, slot: number) => piece === slot;

export function puzzleReward(size: PuzzleSize, misses: number) {
  const n = size.cols * size.rows;
  return 8 + n * 3 + Math.max(0, n - misses);
}
