// ─── Playground Pals: pure game logic (no DOM) ───────────────────────────────
//
// The park is a COLS x ROWS tile grid. Pieces of equipment cover rectangles of
// tiles and block walking; painted paths are cheaper to walk on. Kids are
// little state machines:
//
//   enter → choose → walk → (queue) → board → (wait) → play → choose … → leave
//
// Positions are in tile units (x right, y down, z up). A kid's (x, y) is the
// spot under their feet; z lifts them off the ground (ladders, swings…).

import { clampPuzzleLevel, nextPuzzleLevel, startingPuzzleLevel } from "./puzzle";
import {
  BASE_VISITORS,
  CHUNK,
  CHUNK_COLS,
  CHUNK_ROWS,
  COLS,
  FUN_PER_VISITOR,
  GATE_INSIDE,
  GATE_OUTSIDE,
  GATE_TILES,
  HAIR_COLORS,
  HAIR_STYLES,
  MAX_KIDS,
  OFFLINE_CAP_MIN,
  OFFLINE_SMILES_PER_PIECE_MIN,
  PANTS_COLORS,
  PATH_COST,
  PIECES,
  PIECE_ORDER,
  QUEUE_MAX,
  REFUND,
  START_SMILES,
  ROWS,
  SHIRT_COLORS,
  SKIN_TONES,
  SPARKLE_CHANCE,
  SPARKLE_MS,
  STAR_BONUS,
  STAR_SCORES,
  START_CHUNKS,
  START_ORIGIN,
  SUPER_STAR_CHANCE,
  landPrice,
  VISITOR_NAMES,
  MULTI_H,
  MULTI_LANES,
  spiralSpec,
  canUpgrade,
  capacityAt,
  levelName,
  MAX_LEVEL,
  UPGRADE_FUN,
  upgradeCost,
  upgradeSpent,
  VISITOR_SPAWN_MS,
  WAIT_FOR_PARTNER_MS,
  WALK_SPEED,
  type KidLook,
  type PieceId,
  TRUCK_EVERY_MS,
  BALLOON_MS,
  LOST_EVERY_MS,
  LOST_FIRST_MS,
  TRUCK_FAN_CHANCE,
  TRUCK_MAX_FANS,
  TRUCK_PATIENCE_MS,
  TRUCK_FIRST_MS,
  TRUCK_PARK_X,
  TRUCK_SPEED,
  TRUCK_STAY_MS,
  TRUCK_W,
} from "./config";

// ─── Randomness (swappable for tests) ─────────────────────────────────────────

let rand: () => number = Math.random;
export function setRandom(fn: () => number) {
  rand = fn;
}
const pick = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
const between = (a: number, b: number) => a + rand() * (b - a);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Pt {
  x: number;
  y: number;
}

export interface Piece {
  uid: number;
  type: PieceId;
  /** Top-left tile. */
  x: number;
  y: number;
  /** Kid id in each seat, or null. */
  users: (number | null)[];
  /** Kids waiting in line, front first. */
  queue: number[];
  /** Spin angle for the merry-go-round. */
  spin: number;
  /** Upgrade level, 0 to MAX_LEVEL. */
  level: number;
}

export type Pose =
  | "stand"
  | "walk"
  | "climb"
  | "slide"
  | "sit"
  | "swing"
  | "dig"
  | "bounce"
  | "hang"
  | "drink"
  | "jump"
  | "wave";

/** Motion layered on top of a hold: swinging, bouncing, spinning… */
export type Osc = "swing" | "seesaw" | "spring" | "merry" | "dig" | "tire" | "trampoline";

export interface Frame {
  x: number;
  y: number;
  z: number;
  /** Time this frame is reached, in ms from the start of the sequence. */
  at: number;
  pose: Pose;
  osc?: Osc;
}

export type KidState =
  | "enter"
  | "choose"
  | "walk"
  | "queue"
  | "board"
  | "wait"
  | "play"
  | "idle"
  | "leave"
  | "exit"
  | "gone";

type AfterWalk = "play" | "queue" | "idle" | "leave";

export interface Kid {
  id: number;
  name: string;
  look: KidLook;
  /** Made by the player (kept in the save, never leaves on their own). */
  own: boolean;
  favorite: PieceId | null;
  x: number;
  y: number;
  z: number;
  pose: Pose;
  facing: 1 | -1;
  state: KidState;
  /** ms spent in the current state. */
  timer: number;
  /** ms to stay idle. */
  idleFor: number;
  path: Pt[];
  pathVersion: number;
  afterWalk: AfterWalk | null;
  target: { uid: number; slot: number } | null;
  frames: Frame[] | null;
  frameT: number;
  energy: number;
  plays: number;
  maxPlays: number;
  recent: PieceId[];
  bubble: { text: string; ms: number } | null;
  speed: number;
  /** Walk-cycle clock. */
  anim: number;
  seed: number;
  /** What they're up to, for the info card. */
  doing: string;
  /** A Super Star visitor: doubles smiles while in the park. */
  special: boolean;
  /** Got a treat from the visiting cart this visit. */
  treat: boolean;
  /** Carrying a balloon (its color), until park.time reaches balloonUntil. */
  balloon: string | null;
  balloonUntil: number;
  /** Lost their toys: tap them to play the Lost & Found matching game. */
  lost: boolean;
}

export type VendorKind = "icecream" | "balloon" | "mail";
/** Visitors take turns in this order. */
export const VENDOR_ORDER: VendorKind[] = ["icecream", "balloon", "mail"];

/** The cart or truck that visits the gate now and then. */
export interface Truck {
  kind: VendorKind;
  phase: "coming" | "parked" | "going";
  /** Left edge, in tiles. */
  x: number;
  /** ms spent parked. */
  ms: number;
  /** The player has served everyone they want to this visit. */
  done: boolean;
}

/** A twinkly bonus a kid leaves behind. Tap it to collect. */
export interface Sparkle {
  id: number;
  x: number;
  y: number;
  value: number;
  ms: number;
}

export interface Floater {
  x: number;
  y: number;
  z: number;
  text: string;
  ms: number;
}

export interface Park {
  pieces: Piece[];
  /** 1 where a path is painted, indexed y * COLS + x. */
  paths: number[];
  kids: Kid[];
  smiles: number;
  totalSmiles: number;
  totalPlays: number;
  unlocked: PieceId[];
  nextUid: number;
  nextKidId: number;
  spawnT: number;
  /** Bumped on every build change, so walking kids re-plan. */
  version: number;
  time: number;
  floaters: Floater[];
  /** Tile → piece uid (0 = free). Rebuilt from `pieces`. */
  occ: Int32Array;
  /** 1 for each plot of land the park owns, indexed cy * CHUNK_COLS + cx. */
  owned: Uint8Array;
  landBought: number;
  sparkles: Sparkle[];
  nextSparkle: number;
  sparklesCollected: number;
  /** Fractions of a smile carried between plays (from star bonuses). */
  smileFrac: number;
  kidsMade: number;
  /** Most kids in the park at once. */
  bestKids: number;
  goalsDone: string[];
  /** Local date (YYYY-MM-DD) the daily gift was last opened, and the streak. */
  lastGift: string;
  giftStreak: number;
  truck: Truck | null;
  /** park.time when the next truck turns up. */
  nextTruck: number;
  /** Which visitor came last, so they take turns. */
  lastVendor: VendorKind | null;
  icecreamsServed: number;
  balloonsMade: number;
  puzzlesDone: number;
  /** Upgrades bought, ever. */
  upgrades: number;
  /** Step on the picture puzzle ladder (see puzzle.ts). */
  puzzleLevel: number;
  /** park.time when a kid next loses their toys. */
  nextLost: number;
  toysFound: number;
}

export interface StepEvents {
  smiles: number;
  plays: number;
  arrived: Kid[];
  left: number;
  unlockable: boolean;
  /** A Super Star just walked in. */
  superStar: Kid | null;
  /** The park's star rating went up to this. */
  newStars: number;
  /** The ice cream truck (or balloon cart) just parked by the gate. */
  truckArrived: boolean;
  /** A kid just lost their toys. */
  kidLost: Kid | null;
}

// ─── Grid helpers ─────────────────────────────────────────────────────────────

const idx = (x: number, y: number) => y * COLS + x;
export const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const isGate = (x: number, y: number) => GATE_TILES.some(([gx, gy]) => gx === x && gy === y);

export function rebuildOcc(park: Park) {
  park.occ.fill(0);
  for (const p of park.pieces) {
    const d = PIECES[p.type];
    for (let y = p.y; y < p.y + d.h; y++)
      for (let x = p.x; x < p.x + d.w; x++) if (inBounds(x, y)) park.occ[idx(x, y)] = p.uid;
  }
}

// ─── Land ─────────────────────────────────────────────────────────────────────

export const chunkOf = (x: number, y: number) => ({ cx: Math.floor(x / CHUNK), cy: Math.floor(y / CHUNK) });
const chunkIdx = (cx: number, cy: number) => cy * CHUNK_COLS + cx;
export const ownsChunk = (park: Park, cx: number, cy: number) =>
  cx >= 0 && cy >= 0 && cx < CHUNK_COLS && cy < CHUNK_ROWS && park.owned[chunkIdx(cx, cy)] === 1;
export const owns = (park: Park, x: number, y: number) =>
  inBounds(x, y) && park.owned[chunkIdx(Math.floor(x / CHUNK), Math.floor(y / CHUNK))] === 1;

/** Plots next to the park that can be bought. */
export function buyablePlots(park: Park): { cx: number; cy: number }[] {
  const out: { cx: number; cy: number }[] = [];
  for (let cy = 0; cy < CHUNK_ROWS; cy++)
    for (let cx = 0; cx < CHUNK_COLS; cx++) {
      if (ownsChunk(park, cx, cy)) continue;
      if (ownsChunk(park, cx - 1, cy) || ownsChunk(park, cx + 1, cy) || ownsChunk(park, cx, cy - 1) || ownsChunk(park, cx, cy + 1))
        out.push({ cx, cy });
    }
  return out;
}

export const nextLandPrice = (park: Park) => landPrice(park.landBought);

export function canBuyPlot(park: Park, cx: number, cy: number) {
  return buyablePlots(park).some((p) => p.cx === cx && p.cy === cy);
}

export function buyPlot(park: Park, cx: number, cy: number): boolean {
  const price = nextLandPrice(park);
  if (!canBuyPlot(park, cx, cy) || park.smiles < price) return false;
  park.smiles -= price;
  park.owned[chunkIdx(cx, cy)] = 1;
  park.landBought++;
  park.version++;
  return true;
}

/** Owned area's bounding box, in tiles (inclusive). */
export function ownedBounds(park: Park) {
  let x0 = COLS;
  let y0 = ROWS;
  let x1 = 0;
  let y1 = 0;
  for (let cy = 0; cy < CHUNK_ROWS; cy++)
    for (let cx = 0; cx < CHUNK_COLS; cx++) {
      if (!ownsChunk(park, cx, cy)) continue;
      x0 = Math.min(x0, cx * CHUNK);
      y0 = Math.min(y0, cy * CHUNK);
      x1 = Math.max(x1, cx * CHUNK + CHUNK - 1);
      y1 = Math.max(y1, cy * CHUNK + CHUNK - 1);
    }
  return { x0, y0, x1, y1 };
}

export const walkable = (park: Park, x: number, y: number) =>
  owns(park, x, y) && park.occ[idx(x, y)] === 0;

export function pieceAt(park: Park, x: number, y: number): Piece | null {
  if (!inBounds(x, y)) return null;
  const uid = park.occ[idx(x, y)];
  return uid ? (park.pieces.find((p) => p.uid === uid) ?? null) : null;
}

export const pieceByUid = (park: Park, uid: number) => park.pieces.find((p) => p.uid === uid) ?? null;
export const kidById = (park: Park, id: number) => park.kids.find((k) => k.id === id) ?? null;

// ─── Path finding (A*, 8 directions, no corner cutting) ──────────────────────

const DIRS: [number, number][] = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/** Tile path from `from` to `to` (inclusive of `to`, exclusive of `from`). */
export function findPath(park: Park, from: Pt, to: Pt): Pt[] | null {
  if (!walkable(park, to.x, to.y)) return null;
  if (from.x === to.x && from.y === to.y) return [];
  const N = COLS * ROWS;
  const g = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const open: number[] = [];
  const f = new Float32Array(N).fill(Infinity);
  const h = (x: number, y: number) => {
    const dx = Math.abs(x - to.x);
    const dy = Math.abs(y - to.y);
    return (Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)) * PATH_COST;
  };
  const start = idx(from.x, from.y);
  g[start] = 0;
  f[start] = h(from.x, from.y);
  open.push(start);
  const goal = idx(to.x, to.y);

  while (open.length) {
    // Small grid: a linear scan beats a heap here.
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
    const cur = open[bi];
    open[bi] = open[open.length - 1];
    open.pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % COLS;
    const cy = (cur - cx) / COLS;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walkable(park, nx, ny)) continue;
      if (dx && dy && (!walkable(park, cx + dx, cy) || !walkable(park, cx, cy + dy))) continue;
      const ni = idx(nx, ny);
      if (closed[ni]) continue;
      const tileCost = park.paths[ni] ? PATH_COST : 1;
      const ng = g[cur] + tileCost * (dx && dy ? Math.SQRT2 : 1);
      if (ng < g[ni]) {
        g[ni] = ng;
        f[ni] = ng + h(nx, ny);
        came[ni] = cur;
        open.push(ni);
      }
    }
  }
  if (came[goal] === -1) return null;
  const out: Pt[] = [];
  for (let c = goal; c !== start; c = came[c]) {
    const x = c % COLS;
    out.push({ x, y: (c - x) / COLS });
  }
  return out.reverse();
}

// ─── Building ─────────────────────────────────────────────────────────────────

export function canPlace(park: Park, type: PieceId, x: number, y: number, ignoreUid = 0) {
  const d = PIECES[type];
  for (let ty = y; ty < y + d.h; ty++)
    for (let tx = x; tx < x + d.w; tx++) {
      if (!owns(park, tx, ty) || isGate(tx, ty)) return false;
      const o = park.occ[idx(tx, ty)];
      if (o && o !== ignoreUid) return false;
    }
  return true;
}

export const isUnlocked = (park: Park, type: PieceId) =>
  PIECES[type].cost === 0 || park.unlocked.includes(type);

/** Spend smiles to unlock a piece. */
export function unlock(park: Park, type: PieceId): boolean {
  if (isUnlocked(park, type) || park.smiles < PIECES[type].cost) return false;
  park.smiles -= PIECES[type].cost;
  park.unlocked.push(type);
  return true;
}

function afterBuild(park: Park) {
  rebuildOcc(park);
  park.version++;
  // Anyone standing where something now sits hops to the nearest free tile.
  for (const k of park.kids) {
    if (k.state === "enter" || k.state === "exit" || k.state === "gone") continue;
    if (k.state === "board" || k.state === "wait" || k.state === "play") continue;
    const tx = Math.floor(k.x);
    const ty = Math.floor(k.y);
    if (!walkable(park, tx, ty)) {
      const free = nearestWalkable(park, tx, ty);
      if (free) {
        k.x = free.x + 0.5;
        k.y = free.y + 0.5;
      }
    }
  }
}

export const canAfford = (park: Park, type: PieceId) => park.smiles >= PIECES[type].build;

/** Build a piece. Costs its build price unless `free` (used for the starter park). */
export function placePiece(park: Park, type: PieceId, x: number, y: number, free = false): Piece | null {
  if (!isUnlocked(park, type) || !canPlace(park, type, x, y)) return null;
  const d = PIECES[type];
  if (!free) {
    if (park.smiles < d.build) return null;
    park.smiles -= d.build;
  }
  const piece: Piece = {
    uid: park.nextUid++,
    type,
    x,
    y,
    users: Array.from({ length: d.capacity }, () => null),
    queue: [],
    spin: 0,
    level: 0,
  };
  park.pieces.push(piece);
  // Paths under equipment stay put, so taking it away again brings them back.
  afterBuild(park);
  return piece;
}

/** Send everyone using or waiting for a piece back to choosing. */
function evict(park: Park, piece: Piece) {
  const ids = [...piece.users.filter((u): u is number => u !== null), ...piece.queue];
  piece.users.fill(null);
  piece.queue = [];
  for (const id of ids) {
    const k = kidById(park, id);
    if (!k) continue;
    k.target = null;
    k.frames = null;
    k.z = 0;
    k.afterWalk = null;
    setState(k, "choose");
  }
}

/** Smiles back when a piece is taken away: half of what it cost, upgrades included. */
export const refundFor = (type: PieceId, level = 0) => Math.floor((PIECES[type].build + upgradeSpent(type, level)) * REFUND);

/** The piece's name at its level, e.g. "Spiral Slide". */
export const pieceName = (p: Piece) => levelName(p.type, p.level);

/** Upgrade a piece one level. Returns false if it's maxed out or too pricey. */
export function upgradePiece(park: Park, uid: number) {
  const p = pieceByUid(park, uid);
  if (!p || !canUpgrade(p.type) || p.level >= MAX_LEVEL) return false;
  const cost = upgradeCost(p.type, p.level);
  if (park.smiles < cost) return false;
  park.smiles -= cost;
  p.level++;
  park.upgrades++;
  const cap = capacityAt(p.type, p.level);
  while (p.users.length < cap) p.users.push(null);
  park.version++;
  return true;
}

/** Take a piece away and give back part of its cost. Returns the refund, or -1. */
export function removePiece(park: Park, uid: number): number {
  const piece = pieceByUid(park, uid);
  if (!piece) return -1;
  evict(park, piece);
  park.pieces = park.pieces.filter((p) => p !== piece);
  const back = refundFor(piece.type, piece.level);
  park.smiles += back;
  afterBuild(park);
  return back;
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Normalised, inclusive tile rectangle between two corners. */
export const rectOf = (a: Pt, b: Pt): Rect => ({
  x0: Math.max(0, Math.min(a.x, b.x)),
  y0: Math.max(0, Math.min(a.y, b.y)),
  x1: Math.min(COLS - 1, Math.max(a.x, b.x)),
  y1: Math.min(ROWS - 1, Math.max(a.y, b.y)),
});

/** Everything a removal box would take away: pieces touching it and path tiles in it. */
export function inRect(park: Park, r: Rect) {
  const pieces = park.pieces.filter((p) => {
    const d = PIECES[p.type];
    return p.x <= r.x1 && p.x + d.w - 1 >= r.x0 && p.y <= r.y1 && p.y + d.h - 1 >= r.y0;
  });
  let paths = 0;
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) paths += park.paths[idx(x, y)];
  const refund = pieces.reduce((sum, p) => sum + refundFor(p.type, p.level), 0);
  return { pieces, paths, refund };
}

/** Clear a whole box at once. Returns what was removed. */
export function removeInRect(park: Park, r: Rect) {
  const found = inRect(park, r);
  for (const p of found.pieces) {
    evict(park, p);
    park.smiles += refundFor(p.type, p.level);
  }
  const gone = new Set(found.pieces);
  park.pieces = park.pieces.filter((p) => !gone.has(p));
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) park.paths[idx(x, y)] = 0;
  afterBuild(park);
  return found;
}

export function movePiece(park: Park, uid: number, x: number, y: number): boolean {
  const piece = pieceByUid(park, uid);
  if (!piece || !canPlace(park, piece.type, x, y, uid)) return false;
  evict(park, piece);
  piece.x = x;
  piece.y = y;
  afterBuild(park);
  return true;
}

/** Paint (on = true) or erase a path tile. Returns true if it changed. */
export function setPath(park: Park, x: number, y: number, on: boolean): boolean {
  if (!owns(park, x, y) || park.occ[idx(x, y)]) return false;
  const v = on ? 1 : 0;
  if (park.paths[idx(x, y)] === v) return false;
  park.paths[idx(x, y)] = v;
  park.version++;
  return true;
}

// ─── Undo ─────────────────────────────────────────────────────────────────────

/** Where everything stood: enough to put the layout back exactly. */
export interface Layout {
  pieces: { uid: number; type: PieceId; x: number; y: number; level: number }[];
  paths: number[];
}

export function snapshotLayout(park: Park): Layout {
  return { pieces: park.pieces.map(({ uid, type, x, y, level }) => ({ uid, type, x, y, level })), paths: [...park.paths] };
}

export function sameLayout(a: Layout, b: Layout) {
  if (a.pieces.length !== b.pieces.length) return false;
  for (let i = 0; i < a.paths.length; i++) if (a.paths[i] !== b.paths[i]) return false;
  const m = new Map(a.pieces.map((p) => [p.uid, p]));
  return b.pieces.every((p) => {
    const o = m.get(p.uid);
    return o && o.x === p.x && o.y === p.y && o.type === p.type;
  });
}

/** Put pieces and paths back how they were (kids on changed pieces hop off). */
export function restoreLayout(park: Park, l: Layout) {
  const want = new Map(l.pieces.map((p) => [p.uid, p]));
  for (const p of [...park.pieces]) {
    const w = want.get(p.uid);
    if (w && w.x === p.x && w.y === p.y) continue;
    evict(park, p);
    park.pieces = park.pieces.filter((q) => q !== p);
  }
  const have = new Set(park.pieces.map((p) => p.uid));
  for (const w of l.pieces) {
    if (have.has(w.uid)) continue;
    park.pieces.push({
      ...w,
      users: Array.from({ length: capacityAt(w.type, w.level) }, () => null),
      queue: [],
      spin: 0,
    });
    park.nextUid = Math.max(park.nextUid, w.uid + 1);
  }
  for (let i = 0; i < park.paths.length; i++) park.paths[i] = l.paths[i] ?? 0;
  afterBuild(park);
}

// ─── Growing together ─────────────────────────────────────────────────────────
// Flowers, bushes and duck ponds that touch side by side join up into one
// bigger thing: a flower garden, a hedge, or a big duck pond.

export const MERGE_TYPES: readonly PieceId[] = ["flowers", "bush", "pond"];
const MERGES = new Set<PieceId>(MERGE_TYPES);

/** What a joined-up group is called. */
export const MERGED_NAMES: Partial<Record<PieceId, string>> = {
  flowers: "Flower Garden",
  bush: "Hedge",
  pond: "Big Duck Pond",
};

/** Extra fun for each piece in a group of two or more (a share of its own fun). */
export const MERGE_BONUS = 0.5;

export interface DecorGroup {
  type: PieceId;
  uids: number[];
  /** Every tile the group covers, as "x,y". */
  tiles: Set<string>;
}

export interface DecorGroups {
  groups: DecorGroup[];
  /** Group for each merged piece (only groups of two or more). */
  byUid: Map<number, DecorGroup>;
}

const groupCache = new WeakMap<Park, { version: number; count: number; groups: DecorGroups }>();

/** Joined-up groups of flowers, bushes and ponds (pieces that share an edge). */
export function decorGroups(park: Park): DecorGroups {
  const hit = groupCache.get(park);
  if (hit && hit.version === park.version && hit.count === park.pieces.length) return hit.groups;
  const owner = new Map<string, Piece>();
  for (const p of park.pieces) {
    if (!MERGES.has(p.type)) continue;
    const d = PIECES[p.type];
    for (let y = p.y; y < p.y + d.h; y++) for (let x = p.x; x < p.x + d.w; x++) owner.set(`${x},${y}`, p);
  }
  const seen = new Set<number>();
  const result: DecorGroups = { groups: [], byUid: new Map() };
  for (const start of park.pieces) {
    if (!MERGES.has(start.type) || seen.has(start.uid)) continue;
    const group: DecorGroup = { type: start.type, uids: [], tiles: new Set() };
    const stack = [start];
    seen.add(start.uid);
    while (stack.length) {
      const p = stack.pop()!;
      group.uids.push(p.uid);
      const d = PIECES[p.type];
      for (let y = p.y; y < p.y + d.h; y++)
        for (let x = p.x; x < p.x + d.w; x++) {
          group.tiles.add(`${x},${y}`);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const n = owner.get(`${x + dx},${y + dy}`);
            if (n && n.type === p.type && !seen.has(n.uid)) {
              seen.add(n.uid);
              stack.push(n);
            }
          }
        }
    }
    if (group.uids.length < 2) continue;
    result.groups.push(group);
    for (const uid of group.uids) result.byUid.set(uid, group);
  }
  groupCache.set(park, { version: park.version, count: park.pieces.length, groups: result });
  return result;
}

/** How many pieces are joined with this one (1 when it stands alone). */
export const groupSize = (park: Park, uid: number) => decorGroups(park).byUid.get(uid)?.uids.length ?? 1;

export function funRating(park: Park) {
  const base = park.pieces.reduce((sum, p) => sum + PIECES[p.type].fun * (1 + p.level * UPGRADE_FUN), 0);
  let bonus = 0;
  for (const g of decorGroups(park).groups) bonus += g.uids.length * PIECES[g.type].fun * MERGE_BONUS;
  return base + bonus;
}

/** Fun + variety + beauty. Drives the star rating. */
export function parkScore(park: Park) {
  const kinds = new Set(park.pieces.filter((p) => PIECES[p.type].kind === "play").map((p) => p.type)).size;
  return Math.round(funRating(park) + kinds * 2);
}

export function starsFor(score: number) {
  let stars = 1;
  for (let i = 1; i < STAR_SCORES.length; i++) if (score >= STAR_SCORES[i]) stars = i + 1;
  return stars;
}

export const parkStars = (park: Park) => starsFor(parkScore(park));

/** Score needed for the next star, or null at five stars. */
export function nextStarAt(park: Park): number | null {
  const s = parkStars(park);
  return s >= STAR_SCORES.length ? null : STAR_SCORES[s];
}

/** How much each play is worth right now. */
export function smileMultiplier(park: Park) {
  const star = 1 + STAR_BONUS * (parkStars(park) - 1);
  const superStar = park.kids.some((k) => k.special && k.state !== "exit" && k.state !== "gone") ? 2 : 1;
  return star * superStar;
}

export const maxVisitors = (park: Park) =>
  Math.min(MAX_KIDS, BASE_VISITORS + Math.floor(funRating(park) / FUN_PER_VISITOR) + parkStars(park) - 1);

// ─── Kids ─────────────────────────────────────────────────────────────────────

export function randomLook(): KidLook {
  return {
    skin: pick(SKIN_TONES),
    hair: pick(HAIR_COLORS.slice(0, 5)),
    hairStyle: pick(HAIR_STYLES).id,
    shirt: pick(SHIRT_COLORS),
    pants: pick(PANTS_COLORS),
  };
}

function setState(k: Kid, s: KidState) {
  k.state = s;
  k.timer = 0;
}

function say(k: Kid, text: string, ms = 1700) {
  k.bubble = { text, ms };
}

export function addKid(
  park: Park,
  o: { name: string; look: KidLook; favorite?: PieceId | null; own: boolean; id?: number; inside?: boolean },
): Kid {
  const id = o.id ?? park.nextKidId++;
  park.nextKidId = Math.max(park.nextKidId, id + 1);
  const kid: Kid = {
    id,
    name: o.name,
    look: o.look,
    own: o.own,
    favorite: o.favorite ?? null,
    x: GATE_OUTSIDE.x + between(-0.3, 0.3),
    y: GATE_OUTSIDE.y,
    z: 0,
    pose: "walk",
    facing: 1,
    state: "enter",
    timer: 0,
    idleFor: 0,
    path: [],
    pathVersion: park.version,
    afterWalk: null,
    target: null,
    frames: null,
    frameT: 0,
    energy: o.own ? 1 : between(0.7, 1),
    plays: 0,
    maxPlays: o.own ? Infinity : Math.floor(between(4, 10)),
    recent: [],
    bubble: null,
    speed: WALK_SPEED * between(0.85, 1.15),
    anim: rand() * 10,
    seed: rand() * 1000,
    doing: "Arriving",
    special: false,
    treat: false,
    balloon: null,
    balloonUntil: 0,
    lost: false,
  };
  if (o.inside) {
    const spot = randomWalkable(park);
    if (spot) {
      kid.x = spot.x + 0.5;
      kid.y = spot.y + 0.5;
      setState(kid, "choose");
    }
  }
  park.kids.push(kid);
  return kid;
}

export function spawnVisitor(park: Park, forceSpecial = false): Kid {
  const used = new Set(park.kids.map((k) => k.name));
  const names = VISITOR_NAMES.filter((n) => !used.has(n));
  const hasSuper = park.kids.some((k) => k.special);
  const special = forceSpecial || (!hasSuper && parkStars(park) >= 2 && rand() < SUPER_STAR_CHANCE);
  const kid = addKid(park, {
    name: special ? "Super Star" : pick(names.length ? names : VISITOR_NAMES),
    look: special
      ? { skin: pick(SKIN_TONES), hair: "#facc15", hairStyle: "curly", shirt: "#facc15", pants: "#a855f7" }
      : randomLook(),
    favorite: rand() < 0.6 ? pick(PIECE_ORDER.filter((t) => PIECES[t].kind === "play")) : null,
    own: false,
  });
  if (special) {
    kid.special = true;
    kid.maxPlays = 6;
    kid.speed *= 1.15;
  }
  return kid;
}

/** Send a kid home through the gate. */
export function sendHome(park: Park, id: number) {
  const k = kidById(park, id);
  if (!k || k.state === "exit" || k.state === "gone") return;
  releaseKid(park, k);
  k.own = false; // so they don't come back from the save
  say(k, "👋");
  goLeave(park, k);
}

function releaseKid(park: Park, k: Kid) {
  if (k.target) {
    const p = pieceByUid(park, k.target.uid);
    if (p) {
      p.users = p.users.map((u) => (u === k.id ? null : u));
      p.queue = p.queue.filter((q) => q !== k.id);
    }
  }
  k.target = null;
  k.frames = null;
  k.z = 0;
}

function nearestWalkable(park: Park, x: number, y: number): Pt | null {
  for (let r = 0; r < Math.max(COLS, ROWS); r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (walkable(park, x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
  return null;
}

function randomWalkable(park: Park, near?: Pt, radius = 4): Pt | null {
  const plots: { cx: number; cy: number }[] = [];
  if (!near)
    for (let cy = 0; cy < CHUNK_ROWS; cy++) for (let cx = 0; cx < CHUNK_COLS; cx++) if (ownsChunk(park, cx, cy)) plots.push({ cx, cy });
  for (let i = 0; i < 30; i++) {
    let x: number;
    let y: number;
    if (near) {
      x = Math.round(near.x + between(-radius, radius));
      y = Math.round(near.y + between(-radius, radius));
    } else {
      if (!plots.length) return null;
      const p = pick(plots);
      x = p.cx * CHUNK + Math.floor(rand() * CHUNK);
      y = p.cy * CHUNK + Math.floor(rand() * CHUNK);
    }
    if (walkable(park, x, y)) return { x, y };
  }
  return null;
}

const tileOf = (k: Kid): Pt => ({
  x: Math.min(COLS - 1, Math.max(0, Math.floor(k.x))),
  y: Math.min(ROWS - 1, Math.max(0, Math.floor(k.y))),
});

/** Walkable tiles hugging a piece, nearest to `toward` first. */
function edgeTiles(park: Park, piece: Piece, toward: Pt): Pt[] {
  const d = PIECES[piece.type];
  const out: Pt[] = [];
  for (let x = piece.x - 1; x <= piece.x + d.w; x++)
    for (let y = piece.y - 1; y <= piece.y + d.h; y++) {
      const inside = x >= piece.x && x < piece.x + d.w && y >= piece.y && y < piece.y + d.h;
      const corner = (x === piece.x - 1 || x === piece.x + d.w) && (y === piece.y - 1 || y === piece.y + d.h);
      if (!inside && !corner && walkable(park, x, y)) out.push({ x, y });
    }
  const dist = (p: Pt) => Math.hypot(p.x + 0.5 - toward.x, p.y + 0.5 - toward.y);
  return out.sort((a, b) => dist(a) - dist(b));
}

// ─── Equipment choreography ───────────────────────────────────────────────────

interface Seat {
  x: number;
  y: number;
  z: number;
  pose: Pose;
  osc?: Osc;
}

/** Where a kid sits on seat-style pieces (local tile coords), or null for routes. */
function seatOf(piece: Piece, slot: number): Seat | null {
  switch (piece.type) {
    case "swings":
      return { x: 0.9 + slot * 1.2, y: 1.15, z: 0.35, pose: "swing", osc: "swing" };
    case "seesaw":
      return { x: slot === 0 ? 0.35 : 2.65, y: 0.6, z: 0.3, pose: "sit", osc: "seesaw" };
    case "sandbox":
      return [
        { x: 0.6, y: 0.75 },
        { x: 1.4, y: 0.85 },
        { x: 1.0, y: 1.5 },
      ].map((p) => ({ ...p, z: 0.05, pose: "dig" as Pose, osc: "dig" as Osc }))[slot];
    case "bench":
      return { x: 0.55 + slot * 0.9, y: 0.62, z: 0.28, pose: "sit" };
    case "spring":
      return { x: 0.5, y: 0.62, z: 0.35, pose: "bounce", osc: "spring" };
    case "merry":
      return { x: 1, y: 1, z: 0.18, pose: "sit", osc: "merry" };
    case "fountain":
      return { x: 0.5, y: 1.05, z: 0, pose: "drink" };
    case "icecream":
      return { x: 0.5, y: 1.1, z: 0, pose: "drink" };
    case "tire":
      return { x: 1, y: 1.1, z: 0.45, pose: "sit", osc: "tire" };
    case "trampoline":
      return { x: 0.65 + slot * 0.7, y: 1.05, z: 0.2, pose: "jump", osc: "trampoline" };
    case "picnic":
      return [
        { x: 0.55, y: 0.45 },
        { x: 1.45, y: 0.45 },
        { x: 0.55, y: 1.75 },
        { x: 1.45, y: 1.75 },
      ].map((p) => ({ ...p, z: 0.3, pose: "sit" as Pose }))[slot];
    case "playhouse":
      return [
        { x: 0.5, y: 1.25, z: 0.55, pose: "wave" as Pose },
        { x: 1.5, y: 1.25, z: 0.55, pose: "stand" as Pose },
        { x: 1.0, y: 2.0, z: 0, pose: "wave" as Pose },
      ][slot];
    default:
      return null;
  }
}

/** Climbing routes for slide and jungle gym (local tile coords, ms). */
function routeFor(piece: Piece, dur: number, slot = 0): Frame[] {
  if (piece.type === "slide" && piece.level >= 3) {
    // Mega Multi-Slide: up the ladder, across the deck to your chute, whee!
    const lx = MULTI_LANES[Math.max(0, slot) % MULTI_LANES.length];
    const H = MULTI_H;
    return [
      { x: 0.55, y: 1.35, z: 0, at: 0, pose: "climb" },
      { x: 0.55, y: 1.0, z: H - 0.1, at: dur * 0.3, pose: "climb" },
      { x: lx, y: 0.7, z: H + 0.05, at: dur * 0.42, pose: "walk" },
      { x: lx, y: 0.95, z: H, at: dur * 0.5, pose: "slide" },
      { x: lx, y: 2.75, z: 0.1, at: dur * 0.82, pose: "slide" },
      { x: lx, y: 3.35, z: 0, at: dur * 0.9, pose: "wave" },
      { x: lx, y: 3.4, z: 0, at: dur, pose: "stand" },
    ];
  }
  if (piece.type === "slide" && piece.level >= 1) {
    // Spiral: round and round the pole on the way down.
    const sp = spiralSpec(piece.level);
    const out: Frame[] = [
      { x: 0.55, y: 1.35, z: 0, at: 0, pose: "climb" },
      { x: 0.55, y: 1.0, z: sp.H - 0.1, at: dur * 0.3, pose: "climb" },
      { x: 0.75, y: 0.75, z: sp.H + 0.05, at: dur * 0.38, pose: "sit" },
    ];
    const steps = Math.round(sp.turns * 8);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const ang = sp.a0 + u * sp.turns * Math.PI * 2;
      out.push({
        x: sp.cx + Math.cos(ang) * sp.r * 0.8,
        y: sp.cy + Math.sin(ang) * sp.r * 0.8 * 0.8,
        z: sp.H - u * (sp.H - 0.1) + 0.05,
        at: dur * (0.45 + u * 0.4),
        pose: "slide",
      });
    }
    out.push({ x: sp.cx, y: 3.3, z: 0, at: dur * 0.92, pose: "wave" });
    out.push({ x: sp.cx, y: 3.4, z: 0, at: dur, pose: "stand" });
    return out;
  }
  if (piece.type === "slide") {
    // Ladder at the back left, platform, chute down the right toward the front.
    return [
      { x: 0.55, y: 1.35, z: 0, at: 0, pose: "climb" },
      { x: 0.55, y: 1.0, z: 1.25, at: dur * 0.32, pose: "climb" },
      { x: 0.75, y: 0.75, z: 1.4, at: dur * 0.42, pose: "sit" },
      { x: 1.4, y: 0.9, z: 1.35, at: dur * 0.5, pose: "slide" },
      { x: 1.45, y: 2.75, z: 0.1, at: dur * 0.82, pose: "slide" },
      { x: 1.45, y: 3.35, z: 0, at: dur * 0.9, pose: "wave" },
      { x: 1.45, y: 3.4, z: 0, at: dur, pose: "stand" },
    ];
  }
  if (piece.type === "monkey") {
    return [
      { x: 0.15, y: 0.6, z: 0, at: 0, pose: "climb" },
      { x: 0.15, y: 0.55, z: 0.95, at: dur * 0.18, pose: "hang" },
      { x: 2.85, y: 0.55, z: 0.95, at: dur * 0.85, pose: "hang" },
      { x: 2.95, y: 0.6, z: 0, at: dur, pose: "stand" },
    ];
  }
  if (piece.type === "wall") {
    return [
      { x: 0.45, y: 1.15, z: 0, at: 0, pose: "climb" },
      { x: 0.55, y: 1.1, z: 1.45, at: dur * 0.45, pose: "climb" },
      { x: 1.0, y: 1.1, z: 1.6, at: dur * 0.58, pose: "wave" },
      { x: 1.45, y: 1.1, z: 1.45, at: dur * 0.65, pose: "climb" },
      { x: 1.55, y: 1.15, z: 0, at: dur, pose: "stand" },
    ];
  }
  if (piece.type === "hopscotch") {
    const out: Frame[] = [];
    const hops = 6;
    for (let i = 0; i <= hops; i++) {
      const y = 2.85 - (i / hops) * 2.7;
      const at = (i / hops) * dur;
      out.push({ x: 0.5, y, z: 0, at, pose: "jump" });
      if (i < hops) out.push({ x: 0.5, y: y - 0.22, z: 0.35, at: at + dur / hops / 2, pose: "jump" });
    }
    return out;
  }
  // Jungle gym: hop between two or three perches, then climb down.
  const perches = [
    { x: 0.55, y: 0.75, z: 0.95 },
    { x: 1.5, y: 0.55, z: 1.55 },
    { x: 2.45, y: 0.75, z: 0.95 },
    { x: 0.6, y: 2.2, z: 0.6 },
    { x: 1.5, y: 1.55, z: 1.9 },
    { x: 2.4, y: 2.2, z: 0.6 },
  ];
  const n = 2 + Math.floor(rand() * 2);
  const chosen: typeof perches = [];
  while (chosen.length < n) {
    const p = pick(perches);
    if (!chosen.includes(p)) chosen.push(p);
  }
  const frames: Frame[] = [];
  const seg = dur / (n * 2 + 1);
  let t = 0;
  for (const p of chosen) {
    frames.push({ ...p, at: (t += seg), pose: "climb" });
    frames.push({ ...p, at: (t += seg), pose: p.z > 1.5 ? "wave" : "hang" });
  }
  return frames;
}

/** Where on a piece a kid wants to start (their seat, or the start of the route). */
function aimFor(p: Piece, slot: number): Pt {
  const seat = slot >= 0 ? seatOf(p, slot) : null;
  if (seat) return localToWorld(p, seat);
  if (p.type === "slide") return localToWorld(p, { x: 0.55, y: 1.6 });
  const first = slot >= 0 && p.type !== "jungle" ? routeFor(p, 1000)[0] : null;
  return first ? localToWorld(p, first) : { x: p.x + 0.5, y: p.y + PIECES[p.type].h };
}

function localToWorld(piece: Piece, p: { x: number; y: number }) {
  return { x: piece.x + p.x, y: piece.y + p.y };
}

/** Hop from where the kid stands onto a seat. */
function boardFrames(k: Kid, piece: Piece, seat: Seat, slot: number): Frame[] {
  const w = localToWorld(piece, seat);
  if (seat.osc === "merry") {
    const o = oscillate(k, piece, "merry", 0, slot);
    w.x += o.dx;
    w.y += o.dy;
  }
  return [
    { x: k.x, y: k.y, z: 0, at: 0, pose: "walk" },
    { x: w.x, y: w.y, z: seat.z, at: 380, pose: seat.pose },
  ];
}

function playFrames(k: Kid, piece: Piece, slot: number): Frame[] {
  const d = PIECES[piece.type];
  const dur = d.useMs * between(0.85, 1.2);
  const seat = seatOf(piece, slot);
  const back = { x: k.x, y: k.y };
  if (seat) {
    const w = localToWorld(piece, seat);
    const exit = piece.type === "fountain" ? back : nearestEdge(piece, w);
    return [
      { x: w.x, y: w.y, z: seat.z, at: 0, pose: seat.pose, osc: seat.osc },
      { x: w.x, y: w.y, z: seat.z, at: dur, pose: seat.pose },
      { x: exit.x, y: exit.y, z: 0, at: dur + 380, pose: "stand" },
    ];
  }
  const route = routeFor(piece, dur, slot).map((f) => ({ ...f, ...localToWorld(piece, f) }));
  const first: Frame = { x: back.x, y: back.y, z: 0, at: 0, pose: "walk" };
  // Shift the route so the first step is a short walk to the ladder.
  const lead = 450;
  const shifted = route.map((f) => ({ ...f, at: f.at + lead }));
  const last = shifted[shifted.length - 1];
  const out = [first, ...shifted];
  if (piece.type !== "slide") {
    const exit = nearestEdge(piece, last);
    out.push({ x: exit.x, y: exit.y, z: 0, at: last.at + 600, pose: "stand" });
  }
  return out;
}

/** The closest point just outside a piece's footprint. */
function nearestEdge(piece: Piece, p: Pt): Pt {
  const d = PIECES[piece.type];
  const cands = [
    { x: p.x, y: piece.y - 0.3 },
    { x: p.x, y: piece.y + d.h + 0.35 },
    { x: piece.x - 0.35, y: p.y },
    { x: piece.x + d.w + 0.35, y: p.y },
  ];
  return cands.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
}

/** Position, height and pose at time t along a frame list. */
export function sampleFrames(frames: Frame[], t: number): { x: number; y: number; z: number; pose: Pose; osc?: Osc; done: boolean } {
  const last = frames[frames.length - 1];
  if (t >= last.at) return { x: last.x, y: last.y, z: last.z, pose: last.pose, done: true };
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (t < b.at) {
      const u = b.at > a.at ? (t - a.at) / (b.at - a.at) : 1;
      const e = u * u * (3 - 2 * u);
      // A little hop between perches.
      const arc = a.pose === "walk" && b.z > 0 ? Math.sin(Math.PI * u) * 0.3 : 0;
      return {
        x: a.x + (b.x - a.x) * e,
        y: a.y + (b.y - a.y) * e,
        z: a.z + (b.z - a.z) * e + arc,
        pose: a.pose,
        osc: a.osc,
        done: false,
      };
    }
  }
  return { x: last.x, y: last.y, z: last.z, pose: last.pose, done: true };
}

/** Extra motion for swinging, bouncing, spinning… in tile units. */
function oscillate(k: Kid, piece: Piece | null, osc: Osc | undefined, t: number, slot: number) {
  const s = t / 1000;
  switch (osc) {
    case "swing": {
      const a = Math.sin(s * 3.1 + slot * 1.3);
      return { dx: 0, dy: a * 0.38, dz: (1 - Math.cos(a * 1.1)) * 0.3 };
    }
    case "seesaw":
      return { dx: 0, dy: 0, dz: (slot === 0 ? 1 : -1) * Math.sin(s * 2.6) * 0.28 + 0.1 };
    case "spring":
      return { dx: Math.sin(s * 5) * 0.06, dy: 0, dz: Math.abs(Math.sin(s * 6)) * 0.22 };
    case "dig":
      return { dx: 0, dy: Math.sin(s * 9 + k.seed) * 0.03, dz: 0 };
    case "tire":
      return { dx: Math.cos(s * 2.2) * 0.32, dy: Math.sin(s * 2.2) * 0.18, dz: Math.abs(Math.cos(s * 2.2)) * 0.12 };
    case "trampoline":
      return { dx: 0, dy: 0, dz: Math.abs(Math.sin(s * 3.6 + slot * 1.1)) * 0.95 };
    case "merry": {
      if (!piece) return { dx: 0, dy: 0, dz: 0 };
      const ang = piece.spin + slot * (Math.PI / 2);
      return { dx: Math.cos(ang) * 0.62, dy: Math.sin(ang) * 0.5, dz: 0 };
    }
    default:
      return { dx: 0, dy: 0, dz: 0 };
  }
}

// ─── Kid brain ────────────────────────────────────────────────────────────────

export const THOUGHT: Record<PieceId, string> = {
  slide: "🛝",
  swings: "🙌",
  jungle: "🧗",
  sandbox: "🏰",
  seesaw: "⚖️",
  bench: "😌",
  spring: "🦆",
  merry: "🌀",
  fountain: "💧",
  tree: "🌳",
  flowers: "🌸",
  bush: "🌿",
  hopscotch: "🦘",
  lamp: "💡",
  picnic: "🥪",
  monkey: "🐒",
  tire: "🛞",
  wall: "🧗",
  icecream: "🍦",
  trampoline: "🤸",
  playhouse: "🏠",
  pond: "🦆",
};

function goLeave(park: Park, k: Kid) {
  if (k.lost) {
    k.lost = false;
    park.nextLost = park.time + 20_000;
  }
  const gate = { x: Math.floor(GATE_INSIDE.x), y: Math.floor(GATE_INSIDE.y) };
  const path = findPath(park, tileOf(k), gate) ?? [];
  k.path = path.map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));
  k.path.push({ x: GATE_INSIDE.x, y: GATE_INSIDE.y });
  k.pathVersion = park.version;
  k.afterWalk = "leave";
  k.doing = "Heading home";
  setState(k, "walk");
}

function walkTo(park: Park, k: Kid, tile: Pt, then: AfterWalk, finalPt?: Pt): boolean {
  const path = findPath(park, tileOf(k), tile);
  if (!path) return false;
  k.path = path.map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));
  if (finalPt) k.path.push(finalPt);
  else if (!k.path.length) k.path.push({ x: tile.x + 0.5, y: tile.y + 0.5 });
  k.pathVersion = park.version;
  k.afterWalk = then;
  setState(k, "walk");
  return true;
}

function choose(park: Park, k: Kid) {
  if (!k.own && (k.plays >= k.maxPlays || k.energy < 0.12)) {
    say(k, "👋");
    goLeave(park, k);
    return;
  }

  if (park.truck?.phase === "parked" && !park.truck.done && !k.treat && rand() < TRUCK_FAN_CHANCE && goToTruck(park, k)) return;

  const here = { x: k.x, y: k.y };
  const tired = k.energy < 0.35;
  const options: { piece: Piece; score: number; free: number }[] = [];
  for (const p of park.pieces) {
    const d = PIECES[p.type];
    if (!d.capacity) continue;
    // Rest spots are for tired kids, but treats (like ice cream) tempt anyone.
    if (d.kind === "rest" && k.energy > 0.7 && d.fun < 1) continue;
    const free = p.users.indexOf(null);
    if (free < 0 && p.queue.length >= QUEUE_MAX) continue;
    const dist = Math.hypot(p.x + d.w / 2 - here.x, p.y + d.h / 2 - here.y);
    let score =
      d.kind === "rest"
        ? (1 - k.energy) * 9 + rand() * 2 + d.fun + p.level
        : d.fun + p.level + rand() * 2.5 - (tired ? 3 : 0) + (k.favorite === p.type ? 3 : 0);
    score -= dist * 0.12;
    if (k.recent.includes(p.type)) score -= 2.5;
    if (free < 0) score -= 1.5 * (p.queue.length + 1);
    // Someone's waiting for a buddy on the seesaw!
    if (d.minUsers > 1 && p.users.some((u) => u !== null) && free >= 0) score += 3;
    options.push({ piece: p, score, free });
  }
  options.sort((a, b) => b.score - a.score);

  for (const opt of options.slice(0, 4)) {
    const p = opt.piece;
    const aim = aimFor(p, opt.free);
    const edges = edgeTiles(park, p, aim);
    // Kids who line up stand a little further along the edge.
    const spot = opt.free >= 0 ? edges[0] : edges[Math.min(edges.length - 1, p.queue.length + 1)];
    if (!spot) continue;
    if (!walkTo(park, k, spot, opt.free >= 0 ? "play" : "queue")) continue;
    if (opt.free >= 0) p.users[opt.free] = k.id;
    else p.queue.push(k.id);
    k.target = { uid: p.uid, slot: opt.free };
    k.doing = opt.free >= 0 ? `Going to the ${PIECES[p.type].name.toLowerCase()}` : `Lining up for the ${PIECES[p.type].name.toLowerCase()}`;
    if (rand() < 0.4) say(k, THOUGHT[p.type]);
    return;
  }

  // Nothing to do (or nothing reachable): wander, and rest on the grass if tired.
  const spot = randomWalkable(park, tileOf(k), 4);
  if (spot && walkTo(park, k, spot, "idle")) {
    k.doing = "Exploring";
    return;
  }
  k.idleFor = between(1200, 2600);
  k.doing = "Looking around";
  setState(k, "idle");
}

function startBoard(park: Park, k: Kid) {
  const p = k.target ? pieceByUid(park, k.target.uid) : null;
  if (!p || !k.target || k.target.slot < 0) {
    setState(k, "choose");
    return;
  }
  const seat = seatOf(p, k.target.slot);
  k.frames = seat ? boardFrames(k, p, seat, k.target.slot) : [];
  k.frameT = 0;
  k.doing = `On the ${PIECES[p.type].name.toLowerCase()}`;
  setState(k, "board");
}

function startPlay(park: Park, k: Kid, p: Piece) {
  k.frames = playFrames(k, p, k.target!.slot);
  k.frameT = 0;
  setState(k, "play");
}

function finishPlay(park: Park, k: Kid, ev: StepEvents) {
  const p = k.target ? pieceByUid(park, k.target.uid) : null;
  if (p) {
    const d = PIECES[p.type];
    p.users = p.users.map((u) => (u === k.id ? null : u));
    k.energy = Math.max(0, Math.min(1, k.energy + d.energy));
    k.recent = [p.type, ...k.recent].slice(0, 2);
    if (d.kind === "play") {
      k.plays++;
      park.totalPlays++;
      ev.plays++;
      const raw = (d.smiles + p.level + (k.favorite === p.type ? 1 : 0)) * smileMultiplier(park) + park.smileFrac;
      const gain = Math.floor(raw);
      park.smileFrac = raw - gain;
      park.smiles += gain;
      park.totalSmiles += gain;
      ev.smiles += gain;
      if (gain > 0) park.floaters.push({ x: k.x, y: k.y, z: 1.2, text: `+${gain}`, ms: 0 });
      if (rand() < SPARKLE_CHANCE * (k.special ? 3 : 1)) {
        const spot = nearestWalkable(park, Math.floor(k.x), Math.floor(k.y));
        if (spot)
          park.sparkles.push({
            id: park.nextSparkle++,
            x: spot.x + 0.5,
            y: spot.y + 0.5,
            value: 3 + parkStars(park) * 2,
            ms: 0,
          });
      }
      if (rand() < 0.45) say(k, k.favorite === p.type ? "💖" : pick(["😄", "🤩", "😁", "🥳"]));
    } else if (p.type === "icecream") {
      park.smiles += d.smiles + p.level;
      park.totalSmiles += d.smiles + p.level;
      ev.smiles += d.smiles + p.level;
      say(k, "🍦");
    } else if (p.level > 0) {
      // Upgraded rest spots make kids happy too.
      park.smiles += p.level;
      park.totalSmiles += p.level;
      ev.smiles += p.level;
      park.floaters.push({ x: k.x, y: k.y, z: 1.2, text: `+${p.level}`, ms: 0 });
    }
  }
  k.target = null;
  k.frames = null;
  k.z = 0;
  k.idleFor = between(300, 900);
  k.doing = "Deciding what's next";
  setState(k, "idle");
}

function moveAlong(k: Kid, dt: number) {
  const target = k.path[0];
  if (!target) return true;
  const dx = target.x - k.x;
  const dy = target.y - k.y;
  const dist = Math.hypot(dx, dy);
  const stepLen = (k.speed * dt) / 1000;
  if (Math.abs(dx) > 0.02) k.facing = dx > 0 ? 1 : -1;
  if (dist <= stepLen) {
    k.x = target.x;
    k.y = target.y;
    k.path.shift();
  } else {
    k.x += (dx / dist) * stepLen;
    k.y += (dy / dist) * stepLen;
  }
  k.anim += dt / 1000;
  return k.path.length === 0;
}

function stepKid(park: Park, k: Kid, dt: number, ev: StepEvents) {
  k.timer += dt;
  if (k.bubble) {
    k.bubble.ms -= dt;
    if (k.bubble.ms <= 0) k.bubble = null;
  }
  k.pose = "stand";
  if (k.balloon && park.time >= k.balloonUntil) k.balloon = null;

  switch (k.state) {
    case "enter": {
      if (!k.path.length) k.path = [{ x: GATE_INSIDE.x + between(-0.4, 0.4), y: GATE_INSIDE.y }];
      k.pose = "walk";
      if (moveAlong(k, dt)) {
        ev.arrived.push(k);
        if (rand() < 0.5 || k.own) say(k, "👋");
        setState(k, "choose");
      }
      break;
    }
    case "choose":
      choose(park, k);
      break;
    case "walk": {
      if (k.pathVersion !== park.version) {
        // The park changed under our feet: plan again to the same place.
        const dest = k.path[k.path.length - 1];
        const then = k.afterWalk;
        if (dest && then) {
          const tile = { x: Math.floor(dest.x), y: Math.floor(dest.y) };
          const ok = then === "leave" ? (goLeave(park, k), true) : walkTo(park, k, tile, then, dest);
          if (!ok) {
            releaseKid(park, k);
            setState(k, "choose");
            break;
          }
        }
        k.pathVersion = park.version;
      }
      k.pose = "walk";
      if (moveAlong(k, dt)) {
        const then = k.afterWalk;
        k.afterWalk = null;
        if (then === "play") startBoard(park, k);
        else if (then === "queue") setState(k, "queue");
        else if (then === "leave") {
          k.path = [{ x: GATE_OUTSIDE.x, y: GATE_OUTSIDE.y + 0.4 }];
          setState(k, "exit");
        } else {
          k.idleFor = between(1200, 3200);
          setState(k, "idle");
          if (isWaiting(k)) {
            // Wait by the gate for as long as the truck stays.
            k.idleFor = park.truck?.phase === "parked" ? TRUCK_PATIENCE_MS : 0;
          } else if (k.energy < 0.25 && k.own) {
            k.doing = "Resting on the grass";
            k.idleFor = 4500;
          }
          if (rand() < 0.15) say(k, pick(["🎵", "🦋", "🙂", "🐦"]));
        }
      }
      break;
    }
    case "queue": {
      const p = k.target ? pieceByUid(park, k.target.uid) : null;
      if (!p) {
        setState(k, "choose");
        break;
      }
      const free = p.users.indexOf(null);
      if (p.queue[0] === k.id && free >= 0) {
        p.queue.shift();
        p.users[free] = k.id;
        k.target = { uid: p.uid, slot: free };
        const spot = edgeTiles(park, p, aimFor(p, free))[0];
        if (!spot || !walkTo(park, k, spot, "play")) startBoard(park, k);
      } else if (k.timer > 15000) {
        releaseKid(park, k);
        say(k, "🤷");
        setState(k, "choose");
      }
      break;
    }
    case "board": {
      k.frameT += dt;
      const f = k.frames && k.frames.length ? sampleFrames(k.frames, k.frameT) : null;
      if (f) {
        k.x = f.x;
        k.y = f.y;
        k.z = f.z;
        k.pose = f.pose;
      }
      if (!f || f.done) {
        const p = k.target ? pieceByUid(park, k.target.uid) : null;
        if (!p) {
          releaseKid(park, k);
          setState(k, "choose");
          break;
        }
        if (PIECES[p.type].minUsers > 1) {
          k.doing = "Waiting for a buddy";
          setState(k, "wait");
        } else startPlay(park, k, p);
      }
      break;
    }
    case "wait": {
      const p = k.target ? pieceByUid(park, k.target.uid) : null;
      if (!p) {
        releaseKid(park, k);
        setState(k, "choose");
        break;
      }
      k.pose = "sit";
      const seat = seatOf(p, k.target!.slot);
      if (seat) {
        const w = localToWorld(p, seat);
        k.x = w.x;
        k.y = w.y;
        k.z = seat.z;
      }
      const ready = p.users.filter((u): u is number => {
        if (u === null) return false;
        return kidById(park, u)?.state === "wait";
      });
      if (ready.length >= PIECES[p.type].minUsers) {
        for (const id of ready) {
          const other = kidById(park, id)!;
          other.doing = `On the ${PIECES[p.type].name.toLowerCase()}`;
          startPlay(park, other, p);
        }
        // Partners share one clock so they stay in sync.
        const shared = Math.max(...ready.map((id) => kidById(park, id)!.frames!.at(-1)!.at));
        for (const id of ready) {
          const other = kidById(park, id)!;
          const fr = other.frames!;
          const scale = shared / fr[fr.length - 1].at;
          other.frames = fr.map((x) => ({ ...x, at: x.at * scale }));
        }
      } else if (k.timer > WAIT_FOR_PARTNER_MS) {
        say(k, "🤷");
        const p2 = p;
        releaseKid(park, k);
        const exit = nearestEdge(p2, { x: k.x, y: k.y });
        k.x = exit.x;
        k.y = exit.y;
        k.idleFor = 600;
        setState(k, "idle");
      }
      break;
    }
    case "play": {
      k.frameT += dt;
      const p = k.target ? pieceByUid(park, k.target.uid) : null;
      const f = sampleFrames(k.frames!, k.frameT);
      const o = oscillate(k, p, f.osc, k.frameT, k.target?.slot ?? 0);
      k.x = f.x + o.dx;
      k.y = f.y + o.dy;
      k.z = Math.max(0, f.z + o.dz);
      k.pose = f.pose;
      if (f.done) finishPlay(park, k, ev);
      break;
    }
    case "idle": {
      k.pose = k.doing === "Resting on the grass" ? "sit" : "stand";
      if (k.timer >= k.idleFor) {
        if (k.doing === "Resting on the grass") k.energy = Math.min(1, k.energy + 0.35);
        if (isWaiting(k)) {
          // Got tired of waiting: back to playing (they can still be served).
          k.doing = "Wandering";
          if (park.truck?.phase === "parked") say(k, "🛝", 1400);
        }
        setState(k, "choose");
      }
      break;
    }
    case "leave":
      goLeave(park, k);
      break;
    case "exit": {
      k.pose = "walk";
      if (moveAlong(k, dt)) {
        setState(k, "gone");
        ev.left++;
      }
      break;
    }
    case "gone":
      break;
  }

  // Snap anyone who drifted onto equipment (while not on it) back to a free tile.
  if ((k.state === "idle" || k.state === "queue") && !walkable(park, Math.floor(k.x), Math.floor(k.y)) && inBounds(Math.floor(k.x), Math.floor(k.y))) {
    const free = nearestWalkable(park, Math.floor(k.x), Math.floor(k.y));
    if (free) {
      k.x = free.x + 0.5;
      k.y = free.y + 0.5;
    }
  }
}

// ─── Visiting carts: ice cream truck, balloon cart ───────────────────────────

const WAIT_TEXT: Record<VendorKind, string> = {
  icecream: "Waiting for ice cream",
  balloon: "Waiting for a balloon",
  mail: "Waiting for the mail",
};
const WAIT_EMOJI: Record<VendorKind, string> = { icecream: "🍦", balloon: "🎈", mail: "✉️" };
const isWaiting = (k: Kid) => k.doing === WAIT_TEXT.icecream || k.doing === WAIT_TEXT.balloon;

/** Kids gather just inside the gate, near where the cart parks. */
function goToTruck(park: Park, k: Kid): boolean {
  const kind = park.truck?.kind ?? "icecream";
  // The mail carrier brings a postcard for the player, not treats for kids.
  if (kind === "mail") return false;
  const fans = park.kids.filter(isWaiting).length;
  if (fans >= TRUCK_MAX_FANS) return false;
  const row = ROWS - 1;
  const spots: Pt[] = [];
  for (let x = 24; x <= 34; x++) for (const y of [row, row - 1]) if (walkable(park, x, y)) spots.push({ x, y });
  if (!spots.length) return false;
  const spot = spots[Math.floor(rand() * spots.length)];
  if (!walkTo(park, k, spot, "idle")) return false;
  k.doing = WAIT_TEXT[kind];
  k.idleFor = TRUCK_PATIENCE_MS;
  say(k, WAIT_EMOJI[kind], 2200);
  return true;
}

/** Kids waiting by the gate (first in line first), for the cart's mini game. */
export function truckFans(park: Park): Kid[] {
  return park.kids.filter((k) => isWaiting(k) && !k.treat && k.state !== "leave" && k.state !== "exit");
}

export const truckHere = (park: Park) => park.truck?.phase === "parked";

/** Bring a cart now. Without a kind, the ice cream truck and balloon cart take turns. */
export function callTruck(park: Park, kind?: VendorKind) {
  if (park.truck) return;
  const next: VendorKind =
    kind ?? VENDOR_ORDER[(VENDOR_ORDER.indexOf(park.lastVendor ?? "mail") + 1) % VENDOR_ORDER.length];
  park.truck = { kind: next, phase: "coming", x: -TRUCK_W - 1, ms: 0, done: false };
  park.lastVendor = next;
}

/**
 * A kid got their treat: happy, a bit of energy back, and back to playing.
 * Pass a balloon color for the balloon cart: they carry it around for a while.
 */
export function serveKid(park: Park, kidId: number, smiles: number, balloon?: string) {
  const k = kidById(park, kidId);
  if (smiles > 0) {
    park.smiles += smiles;
    park.totalSmiles += smiles;
  }
  if (balloon) park.balloonsMade++;
  else park.icecreamsServed++;
  if (!k) return;
  k.treat = true;
  k.energy = Math.min(1, k.energy + 0.3);
  if (balloon) {
    k.balloon = balloon;
    k.balloonUntil = park.time + BALLOON_MS;
  }
  say(k, balloon ? "🎈😄" : "🍦😋", 2600);
  park.floaters.push({ x: k.x, y: k.y, z: 1.2, text: `+${smiles}`, ms: 0 });
  if (isWaiting(k)) {
    k.doing = balloon ? "Showing off a balloon" : "Eating ice cream";
    k.idleFor = k.timer + 3500;
  }
}

/**
 * The postcard puzzle is done: smiles, the next puzzle's difficulty moves with
 * how it went, and the mail carrier heads off. Returns the new level.
 */
export function finishPuzzle(park: Park, smiles: number, result?: { pieces: number; misses: number }) {
  park.smiles += smiles;
  park.totalSmiles += smiles;
  park.puzzlesDone++;
  if (result) park.puzzleLevel = nextPuzzleLevel(park.puzzleLevel, result.pieces, result.misses);
  closeTruck(park);
  return park.puzzleLevel;
}

/** A game of tag is over: whatever smiles she earned running and tagging. */
export function finishTag(park: Park, smiles: number) {
  const gain = Math.max(0, Math.round(smiles));
  park.smiles += gain;
  park.totalSmiles += gain;
  return gain;
}

/** Keep the cart parked while the player is playing its mini game. */
export function holdTruck(park: Park) {
  const tr = park.truck;
  if (tr?.phase === "parked") tr.ms = Math.min(tr.ms, TRUCK_STAY_MS - 8000);
}

/** Done for this visit: the cart heads off soon. */
export function closeTruck(park: Park) {
  if (!park.truck) return;
  park.truck.done = true;
  park.truck.ms = Math.max(park.truck.ms, TRUCK_STAY_MS - 6000);
}

// ─── Lost & Found ────────────────────────────────────────────────────────────

export const lostKid = (park: Park) => park.kids.find((k) => k.lost) ?? null;

function stepLost(park: Park, ev: StepEvents) {
  const lost = lostKid(park);
  if (lost) {
    // Keep a little "where are my toys?" bubble showing.
    if (!lost.bubble) say(lost, "🧸❓", 1800);
    return;
  }
  if (park.time < park.nextLost) return;
  const pool = park.kids.filter((k) => !["enter", "leave", "exit", "gone"].includes(k.state));
  if (!pool.length) {
    park.nextLost = park.time + 10_000;
    return;
  }
  // Own kids are favorites to help, but anyone can lose a toy.
  const own = pool.filter((k) => k.own);
  const from = own.length && rand() < 0.6 ? own : pool;
  const k = from[Math.floor(rand() * from.length)];
  k.lost = true;
  say(k, "😢🧸❓", 2600);
  ev.kidLost = k;
}

/** The toys were found: the kid cheers and smiles are earned. */
export function findToys(park: Park, kidId: number, smiles: number) {
  const k = kidById(park, kidId);
  park.smiles += smiles;
  park.totalSmiles += smiles;
  park.toysFound++;
  park.nextLost = park.time + between(LOST_EVERY_MS[0], LOST_EVERY_MS[1]);
  if (!k) return;
  k.lost = false;
  k.energy = 1;
  say(k, "🧸💖", 2800);
  park.floaters.push({ x: k.x, y: k.y, z: 1.2, text: `+${smiles}`, ms: 0 });
}

function stepTruck(park: Park, dt: number, ev: StepEvents) {
  const tr = park.truck;
  if (!tr) {
    if (park.time >= park.nextTruck) callTruck(park);
    return;
  }
  const move = (TRUCK_SPEED * dt) / 1000;
  if (tr.phase === "coming") {
    // Ease in to the parking spot.
    const left = TRUCK_PARK_X - tr.x;
    tr.x += Math.min(left, Math.max(move * 0.25, move * Math.min(1, left / 4)));
    if (TRUCK_PARK_X - tr.x < 0.02) {
      tr.x = TRUCK_PARK_X;
      tr.phase = "parked";
      tr.ms = 0;
      ev.truckArrived = true;
    }
  } else if (tr.phase === "parked") {
    tr.ms += dt;
    if (tr.ms >= TRUCK_STAY_MS) {
      tr.phase = "going";
      for (const k of park.kids) {
        if (isWaiting(k)) {
          k.doing = "Wandering";
          k.idleFor = 0;
          if (k.state === "idle") say(k, "😢", 1500);
        }
      }
    }
  } else {
    tr.x += move * Math.min(1, 0.3 + (tr.x - TRUCK_PARK_X) / 3);
    if (tr.x > COLS + 1) {
      park.truck = null;
      park.nextTruck = park.time + between(TRUCK_EVERY_MS[0], TRUCK_EVERY_MS[1]);
      for (const k of park.kids) k.treat = false;
    }
  }
}

// ─── Main step ────────────────────────────────────────────────────────────────

export function step(park: Park, dtIn: number): StepEvents {
  const dt = Math.min(100, dtIn);
  park.time += dt;
  const ev: StepEvents = { smiles: 0, plays: 0, arrived: [], left: 0, unlockable: false, superStar: null, newStars: 0, truckArrived: false, kidLost: null };
  const before = park.smiles;
  const starsBefore = parkStars(park);

  for (const p of park.pieces) {
    if (p.type === "merry" && p.users.some((u) => u !== null && kidById(park, u)?.state === "play")) {
      p.spin += (dt / 1000) * 1.6;
    }
  }

  for (const k of park.kids) stepKid(park, k, dt, ev);
  park.kids = park.kids.filter((k) => k.state !== "gone");

  // New visitors wander in while there's room.
  park.spawnT -= dt;
  if (park.spawnT <= 0) {
    park.spawnT = between(VISITOR_SPAWN_MS[0], VISITOR_SPAWN_MS[1]);
    const visitors = park.kids.filter((k) => !k.own).length;
    if (visitors < maxVisitors(park) && park.kids.length < MAX_KIDS) {
      const kid = spawnVisitor(park);
      if (kid.special) ev.superStar = kid;
    }
  }

  stepTruck(park, dt, ev);
  stepLost(park, ev);

  for (const sp of park.sparkles) sp.ms += dt;
  park.sparkles = park.sparkles.filter((sp) => sp.ms < SPARKLE_MS);
  const starsNow = parkStars(park);
  if (starsNow > starsBefore) ev.newStars = starsNow;

  for (const f of park.floaters) f.ms += dt;
  park.bestKids = Math.max(park.bestKids, park.kids.length);
  park.floaters = park.floaters.filter((f) => f.ms < 1400);

  ev.unlockable = PIECE_ORDER.some(
    (t) => !isUnlocked(park, t) && PIECES[t].cost <= park.smiles && PIECES[t].cost > before,
  );
  return ev;
}

// ─── Creating, saving and loading ─────────────────────────────────────────────

/** Tap a sparkle: returns the smiles it was worth (0 if it's gone). */
export function collectSparkle(park: Park, id: number): number {
  const sp = park.sparkles.find((x) => x.id === id);
  if (!sp) return 0;
  park.sparkles = park.sparkles.filter((x) => x !== sp);
  park.smiles += sp.value;
  park.totalSmiles += sp.value;
  park.sparklesCollected++;
  park.floaters.push({ x: sp.x, y: sp.y, z: 0.6, text: `+${sp.value}`, ms: 0 });
  return sp.value;
}

export function emptyPark(): Park {
  const owned = new Uint8Array(CHUNK_COLS * CHUNK_ROWS);
  for (const [cx, cy] of START_CHUNKS) owned[cy * CHUNK_COLS + cx] = 1;
  return {
    pieces: [],
    paths: Array.from({ length: COLS * ROWS }, () => 0),
    kids: [],
    smiles: 0,
    totalSmiles: 0,
    totalPlays: 0,
    unlocked: [],
    nextUid: 1,
    nextKidId: 1,
    spawnT: 1200,
    version: 0,
    time: 0,
    floaters: [],
    occ: new Int32Array(COLS * ROWS),
    owned,
    landBought: 0,
    sparkles: [],
    nextSparkle: 1,
    sparklesCollected: 0,
    smileFrac: 0,
    kidsMade: 0,
    bestKids: 0,
    goalsDone: [],
    lastGift: "",
    giftStreak: 0,
    truck: null,
    nextTruck: TRUCK_FIRST_MS,
    lastVendor: null,
    icecreamsServed: 0,
    balloonsMade: 0,
    puzzlesDone: 0,
    puzzleLevel: 0,
    upgrades: 0,
    nextLost: LOST_FIRST_MS,
    toysFound: 0,
  };
}

/** A small starter park so there's something to play on right away. */
export function createPark(): Park {
  const park = emptyPark();
  // A path from the gate up the middle, then branching left and right.
  const o = START_ORIGIN;
  for (let y = 7; y < 16; y++) for (const x of [11, 12]) park.paths[idx(o.x + x, o.y + y)] = 1;
  for (let x = 6; x <= 17; x++) park.paths[idx(o.x + x, o.y + 7)] = 1;
  placePiece(park, "slide", o.x + 6, o.y + 8, true);
  placePiece(park, "swings", o.x + 15, o.y + 8, true);
  placePiece(park, "sandbox", o.x + 8, o.y + 4, true);
  placePiece(park, "bench", o.x + 14, o.y + 5, true);
  park.smiles = START_SMILES;
  park.totalSmiles = START_SMILES;
  return park;
}

export interface SavedKid {
  id: number;
  name: string;
  look: KidLook;
  favorite: PieceId | null;
}

export interface SavedPark {
  v: 1 | 2 | 3;
  /** Grid width when saved (v1 parks were 16 wide), for converting path indexes. */
  cols?: number;
  pieces: { uid: number; type: PieceId; x: number; y: number; level?: number }[];
  /** Painted path tile indexes. */
  paths: number[];
  kids: SavedKid[];
  smiles: number;
  totalSmiles: number;
  totalPlays: number;
  unlocked: PieceId[];
  lastSeen: number;
  /** v3+ */
  owned?: number[];
  landBought?: number;
  sparklesCollected?: number;
  kidsMade?: number;
  bestKids?: number;
  goalsDone?: string[];
  lastGift?: string;
  giftStreak?: number;
  icecreamsServed?: number;
  balloonsMade?: number;
  toysFound?: number;
  puzzlesDone?: number;
  puzzleLevel?: number;
  upgrades?: number;
}

export function serialize(park: Park, now: number): SavedPark {
  return {
    v: 3,
    cols: COLS,
    pieces: park.pieces.map(({ uid, type, x, y, level }) => (level ? { uid, type, x, y, level } : { uid, type, x, y })),
    paths: park.paths.flatMap((v, i) => (v ? [i] : [])),
    kids: park.kids
      .filter((k) => k.own)
      .map(({ id, name, look, favorite }) => ({ id, name, look, favorite })),
    smiles: park.smiles,
    totalSmiles: park.totalSmiles,
    totalPlays: park.totalPlays,
    unlocked: park.unlocked,
    lastSeen: now,
    owned: Array.from(park.owned).flatMap((v, i) => (v ? [i] : [])),
    landBought: park.landBought,
    sparklesCollected: park.sparklesCollected,
    kidsMade: park.kidsMade,
    bestKids: park.bestKids,
    goalsDone: park.goalsDone,
    lastGift: park.lastGift,
    giftStreak: park.giftStreak,
    icecreamsServed: park.icecreamsServed,
    balloonsMade: park.balloonsMade,
    toysFound: park.toysFound,
    puzzlesDone: park.puzzlesDone,
    puzzleLevel: park.puzzleLevel,
    upgrades: park.upgrades,
  };
}

export function deserialize(saved: SavedPark): Park {
  const park = emptyPark();
  // Parks saved before land plots lived at the top-left; move them to the start plots.
  const legacy = (saved.v ?? 1) < 3;
  const ox = legacy ? START_ORIGIN.x : 0;
  const oy = legacy ? START_ORIGIN.y : 0;
  if (!legacy && saved.owned) {
    park.owned.fill(0);
    for (const i of saved.owned) if (i >= 0 && i < park.owned.length) park.owned[i] = 1;
    for (const [cx, cy] of START_CHUNKS) park.owned[cy * CHUNK_COLS + cx] = 1;
  }
  park.landBought = saved.landBought ?? 0;
  park.sparklesCollected = saved.sparklesCollected ?? 0;
  park.kidsMade = saved.kidsMade ?? (saved.kids ?? []).length;
  park.goalsDone = saved.goalsDone ?? [];
  park.bestKids = saved.bestKids ?? 0;
  park.lastGift = saved.lastGift ?? "";
  park.giftStreak = saved.giftStreak ?? 0;
  park.icecreamsServed = saved.icecreamsServed ?? 0;
  park.balloonsMade = saved.balloonsMade ?? 0;
  park.toysFound = saved.toysFound ?? 0;
  park.puzzlesDone = saved.puzzlesDone ?? 0;
  park.puzzleLevel = clampPuzzleLevel(saved.puzzleLevel ?? startingPuzzleLevel(park.puzzlesDone));
  park.upgrades = saved.upgrades ?? 0;
  const oldCols = saved.cols ?? 16;
  for (const i of saved.paths ?? []) {
    const x = (i % oldCols) + ox;
    const y = Math.floor(i / oldCols) + oy;
    if (owns(park, x, y)) park.paths[idx(x, y)] = 1;
  }
  park.smiles = saved.smiles ?? 0;
  park.totalSmiles = saved.totalSmiles ?? park.smiles;
  park.totalPlays = saved.totalPlays ?? 0;
  park.unlocked = (saved.unlocked ?? []).filter((t) => t in PIECES);
  for (const sp of saved.pieces ?? []) {
    const p = { ...sp, x: sp.x + ox, y: sp.y + oy };
    if (!(p.type in PIECES) || !canPlace(park, p.type, p.x, p.y)) continue;
    const level = canUpgrade(p.type) ? Math.max(0, Math.min(MAX_LEVEL, Math.round(sp.level ?? 0))) : 0;
    park.pieces.push({
      uid: p.uid,
      type: p.type,
      x: p.x,
      y: p.y,
      users: Array.from({ length: capacityAt(p.type, level) }, () => null),
      queue: [],
      spin: 0,
      level,
    });
    park.nextUid = Math.max(park.nextUid, p.uid + 1);
    rebuildOcc(park);
  }
  for (const k of saved.kids ?? []) {
    addKid(park, { ...k, own: true, inside: true });
  }
  return park;
}

/** Smiles earned while the park was closed (gentler than live play, capped). */
export function offlineSmiles(park: Park, elapsedMs: number): number {
  const minutes = Math.min(OFFLINE_CAP_MIN, Math.max(0, elapsedMs / 60000));
  if (minutes < 2) return 0;
  const players = park.pieces.filter((p) => PIECES[p.type].kind === "play").length;
  return Math.floor(minutes * players * OFFLINE_SMILES_PER_PIECE_MIN);
}

/** The next locked piece, for the "save up for…" hint. */
export function nextUnlock(park: Park): PieceId | null {
  return (
    PIECE_ORDER.filter((t) => !isUnlocked(park, t)).sort((a, b) => PIECES[a].cost - PIECES[b].cost)[0] ?? null
  );
}
