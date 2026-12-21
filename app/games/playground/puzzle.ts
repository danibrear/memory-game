// ─── Playground Pals: "Picture Puzzle" (pure logic, no DOM) ─────────────────
// The mail carrier brings a postcard of the player's own park, cut into
// pieces. Drag (or tap, then tap a spot) each piece into place.

export interface PuzzleSize {
  cols: number;
  rows: number;
}

/** 4 pieces for the first puzzle, then 6, then 9. */
export function puzzleSize(done: number): PuzzleSize {
  if (done < 1) return { cols: 2, rows: 2 };
  if (done < 3) return { cols: 3, rows: 2 };
  return { cols: 3, rows: 3 };
}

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
