import { dealQuilt, type Difficulty, type Puzzle } from "./puzzle";

/**
 * Deals quilts in a Web Worker, because a 10×10 can take a second or two to
 * sew. `warm` starts the next one early so "New quilt" feels instant.
 */

export interface DealRequest {
  n: number;
  difficulty: Difficulty;
}

let worker: Worker | null = null;
let warmed: { key: string; quilt: Promise<Puzzle> } | null = null;

const keyOf = ({ n, difficulty }: DealRequest) => `${n}-${difficulty}`;

/** Drops a deal nobody wants any more, so it can't hold up the next one. */
function cancel() {
  worker?.terminate();
  worker = null;
  warmed = null;
}

function sew(req: DealRequest): Promise<Puzzle> {
  if (typeof Worker === "undefined") {
    return Promise.resolve(dealQuilt(req.n, req.difficulty));
  }
  return new Promise((resolve) => {
    const w = (worker ??= new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }));
    w.onmessage = (e: MessageEvent<Puzzle>) => resolve(e.data);
    w.onerror = () => {
      cancel();
      resolve(dealQuilt(req.n, req.difficulty));
    };
    w.postMessage(req);
  });
}

export function warm(req: DealRequest) {
  const key = keyOf(req);
  if (warmed?.key === key) return;
  cancel();
  warmed = { key, quilt: sew(req) };
}

export function deal(req: DealRequest): Promise<Puzzle> {
  warm(req);
  const { quilt } = warmed!;
  warmed = null;
  return quilt;
}
