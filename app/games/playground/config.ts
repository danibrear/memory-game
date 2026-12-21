// ─── Playground Pals: tuning, pieces and kid looks ───────────────────────────
//
// Everything a designer might want to tweak lives here. Adding a new piece of
// equipment is one entry in PIECES plus a `playFrames` case in engine.ts and a
// draw function in render.ts.

export const COLS = 56;
export const ROWS = 32;

/** The world is split into square plots of land. You start owning a few. */
export const CHUNK = 8;
export const CHUNK_COLS = COLS / CHUNK;
export const CHUNK_ROWS = ROWS / CHUNK;
/** Plots owned at the start: a 24 x 16 park at the bottom middle. */
export const START_CHUNKS: ReadonlyArray<readonly [number, number]> = [
  [2, 2], [3, 2], [4, 2],
  [2, 3], [3, 3], [4, 3],
];
/** Top-left tile of the starting park (older, smaller saves are moved here). */
export const START_ORIGIN = { x: 16, y: 16 };
/**
 * Price of the next plot, given how many have been bought already. It grows
 * faster and faster, so a big park is something to save up for and weigh
 * against upgrades.
 */
export const landPrice = (bought: number) => Math.round((80 * 1.32 ** bought + 40 * bought) / 10) * 10;

/** Tiles in the bottom row that make up the gate. Nothing can be built there. */
export const GATE_TILES: ReadonlyArray<readonly [number, number]> = [
  [27, ROWS - 1],
  [28, ROWS - 1],
];
/** Where kids appear (just outside the fence) and where they walk out. */
export const GATE_OUTSIDE = { x: 28, y: ROWS + 0.7 };
export const GATE_INSIDE = { x: 28, y: ROWS - 0.5 };

// ─── Park rating & surprises ─────────────────────────────────────────────────

/** Park score needed for 1 to 5 stars. Score = fun + 2 per kind of play piece + beauty. */
export const STAR_SCORES = [0, 18, 40, 75, 120];
/** Extra smiles per play for each star above the first. */
export const STAR_BONUS = 0.1;
/** Chance a kid drops a tappable sparkle after playing. */
export const SPARKLE_CHANCE = 0.1;
export const SPARKLE_MS = 15000;
/** Chance a new visitor is a Super Star (needs 2+ stars). Doubles smiles while visiting. */
export const SUPER_STAR_CHANCE = 0.05;
/** One full day and night, in ms. */
export const DAY_MS = 6 * 60 * 1000;

// ─── Ice cream truck ──────────────────────────────────────────────────────────
/** First visit soon after opening, so it gets discovered. */
export const TRUCK_FIRST_MS = 45_000;
/** Then every few minutes. */
export const TRUCK_EVERY_MS: [number, number] = [150_000, 240_000];
/** How long it waits by the gate before driving off. */
export const TRUCK_STAY_MS = 90_000;
/** Where the truck parks: its left edge, on the street right of the gate. */
export const TRUCK_PARK_X = 30.5;
export const TRUCK_W = 3.4;
export const TRUCK_SPEED = 7;
/** Chance an idle kid runs over to wait by the gate for ice cream. */
export const TRUCK_FAN_CHANCE = 0.35;
/** At most this many kids wait by the gate; the rest keep playing. */
export const TRUCK_MAX_FANS = 6;
/** How long a kid waits for ice cream before going back to play. */
export const TRUCK_PATIENCE_MS = 35_000;
/** How long a kid carries a balloon from the balloon cart. */
export const BALLOON_MS = 4 * 60_000;

// ─── Lost & Found ─────────────────────────────────────────────────────────────
/** A kid loses their toys now and then; she helps with a matching game. */
export const LOST_FIRST_MS = 100_000;
export const LOST_EVERY_MS: [number, number] = [150_000, 260_000];

/** Visitors who wander in on their own. Kids the player makes never leave. */
export const MAX_KIDS = 60;
export const BASE_VISITORS = 3;
/** One extra visitor allowed for every this much total fun in the park. */
export const FUN_PER_VISITOR = 4;
export const VISITOR_SPAWN_MS: readonly [number, number] = [4000, 9000];

export const WALK_SPEED = 1.8; // tiles per second
export const PATH_COST = 0.55; // relative to grass = 1
export const WAIT_FOR_PARTNER_MS = 9000;
export const QUEUE_MAX = 2;

/** Smiles a brand-new park starts with, so there's something to spend. */
export const START_SMILES = 30;
/** Share of the build cost given back when something is removed. */
export const REFUND = 0.5;

/** Offline earnings: smiles per minute for each play piece. */
export const OFFLINE_SMILES_PER_PIECE_MIN = 0.12;
export const OFFLINE_CAP_MIN = 8 * 60;

export type PieceId =
  | "slide"
  | "swings"
  | "jungle"
  | "sandbox"
  | "seesaw"
  | "bench"
  | "spring"
  | "flowers"
  | "bush"
  | "tree"
  | "hopscotch"
  | "fountain"
  | "lamp"
  | "picnic"
  | "monkey"
  | "tire"
  | "wall"
  | "icecream"
  | "trampoline"
  | "merry"
  | "playhouse"
  | "pond";

export type PieceKind = "play" | "rest" | "decor";

export interface PieceDef {
  id: PieceId;
  name: string;
  /** Short line for the shop / tray tooltip. */
  blurb: string;
  kind: PieceKind;
  w: number;
  h: number;
  /** Kids on it at once. */
  capacity: number;
  /** Kids needed before anyone can start (the seesaw needs a partner). */
  minUsers: number;
  /** How long one go lasts, in ms. */
  useMs: number;
  /** How much kids want to use it. Also counts toward the park's fun rating. */
  fun: number;
  /** Energy change for one go. Negative = tiring, positive = restful. */
  energy: number;
  /** Smiles earned for one go. */
  smiles: number;
  /** Smiles to unlock it once (0 = unlocked from the start). */
  cost: number;
  /** Smiles to build each one. */
  build: number;
  /** Main color, used for the tray tile tint. */
  color: string;
}

type Row = Omit<PieceDef, "id">;
const row = (
  name: string, blurb: string, kind: PieceKind, w: number, h: number,
  capacity: number, minUsers: number, useMs: number, fun: number, energy: number,
  smiles: number, cost: number, build: number, color: string,
): Row => ({ name, blurb, kind, w, h, capacity, minUsers, useMs, fun, energy, smiles, cost, build, color });

//                               name              blurb                         kind     w  h  cap min  useMs  fun  energy smiles unlock build color
const TABLE: Record<PieceId, Row> = {
  slide:      row("Slide",          "Climb up, whoosh down!",     "play",  2, 3, 1, 1, 4200, 4,   -0.08, 1, 0,   15, "#f97316"),
  swings:     row("Swings",         "Two seats, big swoops.",     "play",  3, 2, 2, 1, 7000, 4,   -0.07, 1, 0,   20, "#3b82f6"),
  jungle:     row("Jungle Gym",     "Room for four climbers.",    "play",  3, 3, 4, 1, 7500, 5,   -0.12, 2, 0,   30, "#22c55e"),
  sandbox:    row("Sandbox",        "Dig, build, repeat.",        "play",  2, 2, 3, 1, 8000, 3,   -0.03, 1, 0,   10, "#eab308"),
  seesaw:     row("Seesaw",         "Better with a buddy.",       "play",  3, 1, 2, 2, 6500, 4,   -0.06, 2, 0,   15, "#a855f7"),
  bench:      row("Bench",          "A comfy spot to rest.",      "rest",  2, 1, 2, 1, 6000, 0,    0.5,  0, 0,    8, "#b45309"),
  spring:     row("Bouncy Duck",    "Boing boing boing!",         "play",  1, 1, 1, 1, 4500, 3,   -0.04, 1, 40,  10, "#facc15"),
  flowers:    row("Flowers",        "Plant them side by side to grow a garden!", "decor", 1, 1, 0, 0, 0,    0.5,  0,    0, 20,   3, "#ec4899"),
  bush:       row("Bush",           "Line them up to grow a hedge!", "decor", 1, 1, 0, 0, 0,    0.5,  0,    0, 25,   3, "#15803d"),
  tree:       row("Tree",           "Shade and apples.",          "decor", 1, 1, 0, 0, 0,    0.5,  0,    0, 60,   6, "#16a34a"),
  hopscotch:  row("Hopscotch",      "Hop, skip, jump!",           "play",  1, 3, 1, 1, 4000, 3,   -0.04, 1, 70,   8, "#f43f5e"),
  fountain:   row("Water Fountain", "A cool drink.",              "rest",  1, 1, 1, 1, 2800, 0.5,  0.3,  0, 90,  12, "#06b6d4"),
  lamp:       row("Lamp Post",      "A cozy glow.",               "decor", 1, 1, 0, 0, 0,    0.5,  0,    0, 120,  6, "#334155"),
  picnic:     row("Picnic Table",   "Snack time for four.",       "rest",  2, 2, 4, 1, 7000, 0.5,  0.45, 0, 110, 15, "#d97706"),
  monkey:     row("Monkey Bars",    "Hand over hand!",            "play",  3, 1, 1, 1, 5000, 5,   -0.1,  2, 150, 25, "#ef4444"),
  tire:       row("Tire Swing",     "Round and round we go.",     "play",  2, 2, 1, 1, 6500, 5,   -0.05, 2, 180, 25, "#475569"),
  wall:       row("Climbing Wall",  "Reach for the top!",         "play",  2, 1, 1, 1, 5500, 5,   -0.12, 2, 220, 30, "#8b5cf6"),
  icecream:   row("Ice Cream Cart", "A sweet treat.",             "rest",  1, 1, 1, 1, 3200, 2,    0.35, 1, 260, 20, "#f472b6"),
  trampoline: row("Trampoline",     "Super high bounces!",        "play",  2, 2, 2, 1, 6000, 6,   -0.1,  3, 320, 35, "#0ea5e9"),
  merry:      row("Merry-Go-Round", "Spin, spin, dizzy!",         "play",  2, 2, 4, 1, 7000, 6,   -0.1,  2, 400, 40, "#ef4444"),
  playhouse:  row("Playhouse",      "A tiny house to play in.",   "play",  2, 2, 3, 1, 8000, 6,   -0.03, 3, 500, 45, "#fb923c"),
  pond:       row("Duck Pond",      "Quack quack! Put two together for a big pond.", "decor", 2, 2, 0, 0, 0,    2,    0,    0, 600, 30, "#38bdf8"),
};

export const PIECES = Object.fromEntries(
  Object.entries(TABLE).map(([id, r]) => [id, { id, ...r }]),
) as Record<PieceId, PieceDef>;

/** Tray order: core pieces first, then unlockables from cheapest. */
export const PIECE_ORDER: PieceId[] = (Object.keys(TABLE) as PieceId[]).sort(
  (a, b) => (TABLE[a].cost === 0 ? -1 : TABLE[a].cost) - (TABLE[b].cost === 0 ? -1 : TABLE[b].cost),
);

// ─── Kid looks ────────────────────────────────────────────────────────────────

export type HairStyle = "short" | "long" | "pigtails" | "curly" | "bun" | "spiky";

export interface KidLook {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  shirt: string;
  pants: string;
}

export const SKIN_TONES = ["#ffe0c7", "#f5c9a5", "#e3a87c", "#c68652", "#9a6338", "#6b4226"];
export const HAIR_COLORS = ["#2b1d14", "#5b3a1e", "#a0612b", "#e6b85c", "#d9502e", "#8b5cf6", "#ec4899"];
export const SHIRT_COLORS = ["#ef4444", "#f97316", "#facc15", "#22c55e", "#06b6d4", "#3b82f6", "#a855f7", "#ec4899", "#ffffff"];
export const PANTS_COLORS = ["#1e3a8a", "#334155", "#7c2d12", "#166534", "#6b21a8", "#be185d"];
export const HAIR_STYLES: { id: HairStyle; label: string }[] = [
  { id: "short", label: "Short" },
  { id: "long", label: "Long" },
  { id: "pigtails", label: "Pigtails" },
  { id: "curly", label: "Curly" },
  { id: "bun", label: "Bun" },
  { id: "spiky", label: "Spiky" },
];

export const VISITOR_NAMES = [
  "Ava", "Leo", "Mia", "Noah", "Zoe", "Eli", "Ivy", "Max", "Lily", "Sam",
  "Ruby", "Finn", "Nora", "Theo", "Ella", "Kai", "Rosie", "Milo", "June", "Owen",
  "Luna", "Jack", "Hazel", "Ezra", "Pip", "Remy", "Wren", "Ollie", "Maya", "Ben",
];

export const NAME_MAX = 14;

// ─── Upgrades ─────────────────────────────────────────────────────────────────
// Every piece of play or rest equipment can be upgraded a few times. Each level
// is worth more smiles per go and draws kids more, and each costs a lot more
// than the last, so upgrading competes with building and buying land.

export const MAX_LEVEL = 3;
/** Upgrade price as a multiple of the piece's build price, for levels 1, 2, 3. */
export const UPGRADE_COST = [10, 30, 80] as const;
/** Extra fun per level, as a share of the piece's own fun. */
export const UPGRADE_FUN = 0.5;

/** Names for each level, where a piece gets its own (others use Super / Mega / Golden). */
const TIER_NAMES: Partial<Record<PieceId, [string, string, string]>> = {
  slide: ["Spiral Slide", "Super Spiral", "Mega Multi-Slide"],
  swings: ["Super Swings", "Sky-High Swings", "Golden Swings"],
  jungle: ["Super Jungle Gym", "Treetop Gym", "Adventure Fort"],
  sandbox: ["Sand Castle Box", "Beach Box", "Golden Sandbox"],
  bench: ["Comfy Bench", "Cushy Bench", "Royal Bench"],
  merry: ["Super Spinner", "Twirly Whirl", "Golden Merry-Go-Round"],
};

export const canUpgrade = (type: PieceId) => PIECES[type].kind !== "decor";

export function levelName(type: PieceId, level: number) {
  const d = PIECES[type];
  if (level <= 0) return d.name;
  const own = TIER_NAMES[type];
  if (own) return own[Math.min(level, MAX_LEVEL) - 1];
  return `${["Super", "Mega", "Golden"][Math.min(level, MAX_LEVEL) - 1]} ${d.name}`;
}

/** Smiles to go from `level` to `level + 1`. */
export function upgradeCost(type: PieceId, level: number) {
  const mult = UPGRADE_COST[Math.min(level, MAX_LEVEL - 1)];
  return Math.ceil((PIECES[type].build * mult) / 5) * 5;
}

/** Smiles spent on upgrades to reach `level`. */
export function upgradeSpent(type: PieceId, level: number) {
  let sum = 0;
  for (let l = 0; l < level; l++) sum += upgradeCost(type, l);
  return sum;
}

/** Kids on a piece at once at a level (the Mega Multi-Slide has three chutes). */
export const capacityAt = (type: PieceId, level: number) => (type === "slide" && level >= 3 ? 3 : PIECES[type].capacity);

/** Where a spiral slide's chute is, for drawing and for the kids riding it. */
export function spiralSpec(level: number) {
  const H = level >= 2 ? 1.85 : 1.35;
  const turns = level >= 2 ? 2.5 : 1.5;
  return { H, turns, cx: 1.4, cy: 1.95, r: 0.5, a0: -Math.PI / 2 };
}

/** Lane centers of the Mega Multi-Slide's three chutes. */
export const MULTI_LANES = [0.98, 1.36, 1.74];
export const MULTI_H = 1.55;

