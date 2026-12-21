/**
 * Catnap Quilt: puzzle rules, solver and generator. Pure logic, no DOM.
 *
 * An N×N quilt is sewn from N patches. Put one cat to bed in every row, every
 * column and every patch, with no two cats touching (diagonals count, except on
 * a 3×3, see `mayTouch`).
 *
 * Every generated quilt has exactly one answer and can be finished by logic
 * alone: `nextStep` is the same solver that writes the in-game hints, and a
 * quilt is only dealt if that solver gets from an empty board to the end.
 */

export type Difficulty = "easy" | "medium" | "hard";

export interface Puzzle {
  n: number;
  /** Patch number (0 to n-1) of every square, row by row. */
  regions: number[];
  /** Square of the cat in each row. */
  solution: number[];
  difficulty: Difficulty;
}

export type Rng = () => number;

export const MIN_SIZE = 3;
export const MAX_SIZE = 10;
/** Smaller quilts have too few squares to be anything but easy. */
export const MIN_SIZE_FOR_LEVELS = 5;

/**
 * Three cats can't fit on a 3×3 without two touching at a corner, so on that
 * size they are allowed to. Every bigger quilt has room for the full rules.
 */
export const mayTouch = (n: number) => n <= 3;

/** Small seedable random generator, so tests can repeat a quilt. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ---------- Rules ---------- */

type Shape = Pick<Puzzle, "n" | "regions">;

/** True when cats on squares `a` and `b` would break a rule together. */
export function clashes({ n, regions }: Shape, a: number, b: number): boolean {
  if (a === b) return false;
  const ra = Math.floor(a / n);
  const rb = Math.floor(b / n);
  const ca = a % n;
  const cb = b % n;
  return (
    ra === rb ||
    ca === cb ||
    regions[a] === regions[b] ||
    (!mayTouch(n) && Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1)
  );
}

/** Every cat that breaks a rule with another cat. */
export function clashingCats(shape: Shape, cats: number[]): Set<number> {
  const bad = new Set<number>();
  for (const a of cats) {
    if (cats.some((b) => clashes(shape, a, b))) bad.add(a);
  }
  return bad;
}

export function isSolved(shape: Shape, cats: number[]): boolean {
  return cats.length === shape.n && clashingCats(shape, cats).size === 0;
}

/** Squares sharing an edge with `cell`. */
export function edgeNeighbors(n: number, cell: number): number[] {
  const r = Math.floor(cell / n);
  const c = cell % n;
  const out: number[] = [];
  if (r > 0) out.push(cell - n);
  if (r < n - 1) out.push(cell + n);
  if (c > 0) out.push(cell - 1);
  if (c < n - 1) out.push(cell + 1);
  return out;
}

/* ---------- Counting answers ---------- */

/** Up to `limit` complete answers, found by brute force. */
export function findSolutions({ n, regions }: Shape, limit = 2): number[][] {
  const found: number[][] = [];
  const picked: number[] = [];
  const place = (row: number, cols: number, used: number, prev: number) => {
    if (row === n) {
      found.push([...picked]);
      return;
    }
    for (let c = 0; c < n && found.length < limit; c++) {
      if (cols & (1 << c) || (!mayTouch(n) && Math.abs(c - prev) <= 1)) continue;
      const region = 1 << regions[row * n + c];
      if (used & region) continue;
      picked.push(row * n + c);
      place(row + 1, cols | (1 << c), used | region, c);
      picked.pop();
    }
  };
  place(0, 0, 0, -9);
  return found;
}

/* ---------- Solving like a person ---------- */

export type UnitKind = "patch" | "row" | "column";
export interface Unit {
  kind: UnitKind;
  index: number;
}

export type Step =
  /** `unit` has a single square left, so the cat goes there. */
  | { type: "place"; unit: Unit; cell: number; level: 1 }
  /** All of `unit`'s open squares sit inside `within`: clear the rest of it. */
  | { type: "confined"; unit: Unit; within: Unit; because: number[]; clear: number[]; level: 1 }
  /** A cat on any of `clear` would leave `unit` with nowhere to go. */
  | { type: "crowd"; unit: Unit; because: number[]; clear: number[]; level: 2 }
  /** k units share the same k lines or patches: nothing else fits there. */
  | { type: "group"; units: Unit[]; within: Unit[]; because: number[]; clear: number[]; level: number };

function unitOf({ n, regions }: Shape, kind: UnitKind, cell: number): number {
  if (kind === "patch") return regions[cell];
  return kind === "row" ? Math.floor(cell / n) : cell % n;
}

/** Squares that could still hold a cat, given the cats and crossed-off squares. */
export function openCells(shape: Shape, cats: number[], crossed: Iterable<number>): boolean[] {
  const open = new Array<boolean>(shape.n * shape.n).fill(true);
  for (const cell of crossed) open[cell] = false;
  for (const cat of cats) {
    open[cat] = false;
    for (let i = 0; i < open.length; i++) if (clashes(shape, cat, i)) open[i] = false;
  }
  return open;
}

function combinations<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  return items.flatMap((item, i) =>
    combinations(items.slice(i + 1), k - 1).map((rest) => [item, ...rest]),
  );
}

const KINDS: UnitKind[] = ["patch", "row", "column"];
/** Which pairs of unit kinds can box each other in. */
const PAIRS: [UnitKind, UnitKind][] = [
  ["patch", "row"],
  ["patch", "column"],
  ["row", "patch"],
  ["column", "patch"],
];
const MAX_GROUP = 4;

/** The simplest next deduction from here, or null if there isn't one. */
export function nextStep(shape: Shape, open: boolean[], cats: number[]): Step | null {
  const { n } = shape;
  // Open squares of every unit still waiting for its cat.
  const waiting = {} as Record<UnitKind, Map<number, number[]>>;
  for (const kind of KINDS) {
    const housed = new Set(cats.map((c) => unitOf(shape, kind, c)));
    const map = new Map<number, number[]>();
    for (let i = 0; i < n; i++) if (!housed.has(i)) map.set(i, []);
    open.forEach((ok, cell) => {
      if (ok) map.get(unitOf(shape, kind, cell))?.push(cell);
    });
    waiting[kind] = map;
  }

  for (const kind of KINDS) {
    for (const [index, cells] of waiting[kind]) {
      if (cells.length === 0) return null; // something was crossed off wrongly
      if (cells.length === 1) {
        return { type: "place", unit: { kind, index }, cell: cells[0], level: 1 };
      }
    }
  }

  const openList = open.flatMap((ok, cell) => (ok ? [cell] : []));

  for (const [kind, inside] of PAIRS) {
    for (const [index, cells] of waiting[kind]) {
      const target = unitOf(shape, inside, cells[0]);
      if (!cells.every((c) => unitOf(shape, inside, c) === target)) continue;
      const clear = openList.filter(
        (c) => unitOf(shape, inside, c) === target && unitOf(shape, kind, c) !== index,
      );
      if (clear.length) {
        const within = { kind: inside, index: target };
        return { type: "confined", unit: { kind, index }, within, because: cells, clear, level: 1 };
      }
    }
  }

  // Fewest open squares first: those are the easiest to spot.
  const units = KINDS.flatMap((kind) =>
    [...waiting[kind]].map(([index, cells]) => ({ unit: { kind, index }, cells })),
  ).sort((a, b) => a.cells.length - b.cells.length);
  for (const { unit, cells } of units) {
    const clear = openList.filter(
      (x) => !cells.includes(x) && cells.every((c) => clashes(shape, x, c)),
    );
    if (clear.length) return { type: "crowd", unit, because: cells, clear, level: 2 };
  }

  for (let k = 2; k <= MAX_GROUP; k++) {
    for (const [kind, inside] of PAIRS) {
      const rows = [...waiting[kind]].map(([index, cells]) => ({
        index,
        cells,
        mask: cells.reduce((m, c) => m | (1 << unitOf(shape, inside, c)), 0),
      }));
      const small = rows.filter((r) => bitCount(r.mask) <= k);
      for (const group of combinations(small, k)) {
        const mask = group.reduce((m, r) => m | r.mask, 0);
        if (bitCount(mask) !== k) continue;
        const members = new Set(group.map((r) => r.index));
        const clear = openList.filter(
          (c) => mask & (1 << unitOf(shape, inside, c)) && !members.has(unitOf(shape, kind, c)),
        );
        if (!clear.length) continue;
        const within: Unit[] = [];
        for (let i = 0; i < n; i++) if (mask & (1 << i)) within.push({ kind: inside, index: i });
        return {
          type: "group",
          units: group.map((r) => ({ kind, index: r.index })),
          within,
          because: group.flatMap((r) => r.cells),
          clear,
          level: k + 1,
        };
      }
    }
  }
  return null;
}

function bitCount(mask: number): number {
  let count = 0;
  for (let m = mask; m; m &= m - 1) count++;
  return count;
}

export interface Solved {
  cats: number[];
  steps: Step[];
}

/** Plays a quilt from empty using only `nextStep`. Null if it gets stuck. */
export function solveByLogic(shape: Shape): Solved | null {
  const cats: number[] = [];
  const crossed = new Set<number>();
  const steps: Step[] = [];
  while (cats.length < shape.n) {
    const step = nextStep(shape, openCells(shape, cats, crossed), cats);
    if (!step) return null;
    steps.push(step);
    if (step.type === "place") cats.push(step.cell);
    else step.clear.forEach((c) => crossed.add(c));
  }
  return { cats: cats.sort((a, b) => a - b), steps };
}

/**
 * Easy: single squares and boxed-in patches. Medium: spotting squares that
 * would crowd a patch out. Hard: reasoning about two or more patches at once.
 */
export function rate(steps: Step[]): Difficulty {
  const top = Math.max(...steps.map((s) => s.level));
  return top <= 1 ? "easy" : top === 2 ? "medium" : "hard";
}

/**
 * A clear way in: some patch is small (three squares or fewer) and sits in one
 * line, or is a single square, so there is an obvious first move.
 */
export function hasClearStart({ n, regions }: Shape): boolean {
  for (let p = 0; p < n; p++) {
    const cells = regions.flatMap((r, i) => (r === p ? [i] : []));
    if (cells.length > 3) continue;
    const oneRow = cells.every((c) => Math.floor(c / n) === Math.floor(cells[0] / n));
    const oneColumn = cells.every((c) => c % n === cells[0] % n);
    if (oneRow || oneColumn) return true;
  }
  return false;
}

/* ---------- Generating ---------- */

/** How far a quilt is from nicely cut: sprawling patches and one-square gifts. */
function flaws({ n, regions }: Shape, difficulty: Difficulty): number {
  const sizes = new Array<number>(n).fill(0);
  regions.forEach((p) => sizes[p]++);
  const gifts = sizes.filter((s) => s === 1).length;
  const sprawl = Math.max(0, Math.max(...sizes) - Math.floor(n * 2.4));
  return sprawl + 3 * Math.max(0, gifts - (difficulty === "easy" ? 1 : 0));
}

/** One cat per row and column, following the touching rule, chosen at random. */
function randomCats(n: number, rng: Rng): number[] {
  const place = (cats: number[]): number[] | null => {
    const row = cats.length;
    if (row === n) return cats;
    for (const c of shuffled([...Array(n).keys()], rng)) {
      if (cats.some((cat) => cat % n === c)) continue;
      if (!mayTouch(n) && row > 0 && Math.abs((cats[row - 1] % n) - c) <= 1) continue;
      const done = place([...cats, row * n + c]);
      if (done) return done;
    }
    return null;
  };
  return place([])!;
}

/** Grows a patch out from every cat. Some patches are greedy, so sizes vary. */
function growPatches(n: number, cats: number[], rng: Rng): number[] {
  const regions = new Array<number>(n * n).fill(-1);
  cats.forEach((cell, i) => (regions[cell] = i));
  const appetite = cats.map(() => 0.15 + rng());
  for (let left = n * n - n; left > 0; left--) {
    const edges: { cell: number; patch: number }[] = [];
    regions.forEach((patch, cell) => {
      if (patch >= 0) return;
      for (const p of new Set(edgeNeighbors(n, cell).map((x) => regions[x]))) {
        if (p >= 0) edges.push({ cell, patch: p });
      }
    });
    let roll = rng() * edges.reduce((sum, e) => sum + appetite[e.patch], 0);
    const pick = edges.find((e) => (roll -= appetite[e.patch]) <= 0) ?? edges[edges.length - 1];
    regions[pick.cell] = pick.patch;
  }
  return regions;
}

export function isConnected(n: number, regions: number[], patch: number, without = -1): boolean {
  const cells = regions.flatMap((r, i) => (r === patch && i !== without ? [i] : []));
  if (!cells.length) return false;
  const inside = new Set(cells);
  const stack = [cells[0]];
  inside.delete(cells[0]);
  while (stack.length) {
    for (const x of edgeNeighbors(n, stack.pop()!)) if (inside.delete(x)) stack.push(x);
  }
  return inside.size === 0;
}

/**
 * Re-sews squares until only `cats` fits. Each extra answer is broken by giving
 * one of its squares to a neighbouring patch, which leaves two cats in that one.
 */
function makeUnique(n: number, start: number[], cats: number[], rng: Rng): number[] | null {
  const regions = [...start];
  const ours = new Set(cats);
  for (let tries = 0; tries < n * 12; tries++) {
    const other = findSolutions({ n, regions }, 2).find((s) => s.some((c) => !ours.has(c)));
    if (!other) return regions;
    const moves = other
      .filter((c) => !ours.has(c) && isConnected(n, regions, regions[c], c))
      .flatMap((cell) =>
        edgeNeighbors(n, cell)
          .map((x) => regions[x])
          .filter((p) => p !== regions[cell])
          .map((patch) => ({ cell, patch })),
      );
    if (!moves.length) return null;
    // Prefer taking from big patches and giving to small ones, to keep sizes fair.
    const size = (patch: number) => regions.filter((r) => r === patch).length;
    const best = shuffled(moves, rng)
      .slice(0, 3)
      .map((m) => ({ ...m, gain: size(regions[m.cell]) - size(m.patch) }));
    const move = best.reduce((a, b) => (b.gain > a.gain ? b : a));
    regions[move.cell] = move.patch;
  }
  return null;
}

const RANK: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };

/** One attempt at a quilt. Null when the attempt isn't fair enough to deal. */
export function tryQuilt(n: number, difficulty: Difficulty, rng: Rng): Puzzle | null {
  const cats = randomCats(n, rng);
  const sewn = makeUnique(n, growPatches(n, cats, rng), cats, rng);
  if (!sewn) return null;

  /** Lower is better, 0 is ready to deal, Infinity can't be played fairly. */
  const judge = (shape: Shape): number => {
    if (!hasClearStart(shape)) return Infinity;
    const solved = solveByLogic(shape);
    if (!solved) return Infinity;
    return flaws(shape, difficulty) + 4 * Math.abs(RANK[rate(solved.steps)] - RANK[difficulty]);
  };

  // Tailor it: move one edge square at a time, keeping changes that don't hurt.
  const regions = sewn;
  const ours = new Set(cats);
  let score = judge({ n, regions });
  for (let tries = 0; score > 0 && tries < n * 40; tries++) {
    const cell = Math.floor(rng() * n * n);
    const from = regions[cell];
    if (ours.has(cell) || !isConnected(n, regions, from, cell)) continue;
    const near = edgeNeighbors(n, cell)
      .map((x) => regions[x])
      .filter((p) => p !== from);
    if (!near.length) continue;
    regions[cell] = near[Math.floor(rng() * near.length)];
    // Getting to the end by logic also proves there is only one answer.
    const next = judge({ n, regions });
    if (next <= score) score = next;
    else regions[cell] = from;
  }
  if (score > 0) return null;

  // Shuffle patch numbers so colors aren't handed out top to bottom.
  const names = shuffled([...Array(n).keys()], rng);
  return { n, regions: regions.map((r) => names[r]), solution: cats, difficulty };
}

/** Keeps trying until a quilt of this size and difficulty comes out right. */
export function dealQuilt(n: number, difficulty: Difficulty, rng: Rng = Math.random): Puzzle {
  for (;;) {
    const quilt = tryQuilt(n, difficulty, rng);
    if (quilt) return quilt;
  }
}
