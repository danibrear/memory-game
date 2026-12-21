// ─── Playground Pals: canvas renderer ─────────────────────────────────────────
//
// Top-down with a little height: a world point (x, y, z) in tiles lands at
// screen (x * s, (y + TOP - z) * s). Everything is drawn procedurally with the
// same ink-and-flat-color kit as Tower Defense, so it scales to any size.

import {
  INK,
  TAU,
  cheeks,
  circle,
  drawMouth,
  ink,
  mulberry32,
  shadeHex,
  shadow,
  starPath,
  type Ctx,
} from "~/games/towerdefense/art";
import { CHUNK, COLS, MULTI_H, MULTI_LANES, spiralSpec, DAY_MS, GATE_TILES, PIECES, ROWS, SPARKLE_MS, TRUCK_W, type KidLook, type PieceId } from "./config";
import {
  buyablePlots,
  canPlace,
  decorGroups,
  inBounds,
  kidById,
  nextLandPrice,
  owns,
  ownedBounds,
  type DecorGroup,
  type Kid,
  type Park,
  type Piece,
  type Pose,
  type Rect,
} from "./engine";

/** Extra tiles above the park (for tall equipment) and below it (the gate). */
export const TOP = 2.0;
export const BOTTOM = 1.3;
export const VIEW_W = COLS;
export const VIEW_H = ROWS + TOP + BOTTOM;

export const toScreen = (x: number, y: number, z: number, s: number) => ({ x: x * s, y: (y + TOP - z) * s });
export const toTile = (px: number, py: number, s: number) => ({ x: px / s, y: py / s - TOP });

const GRASS = "#8fd16a";
const GRASS_2 = "#84c75f";
const PATH = "#f1d9a6";
const PATH_EDGE = "#ddbb7d";
const WOOD = "#b7793f";
const METAL = "#64748b";

// ─── Ghost / tool overlay ─────────────────────────────────────────────────────

export type Overlay =
  | { kind: "none" }
  | {
      kind: "place";
      type: PieceId;
      x: number;
      y: number;
      ignoreUid?: number;
      afford?: boolean;
      /** More spots planned at once (touch planting of small pieces). */
      more?: { x: number; y: number; ok: boolean }[];
    }
  | { kind: "box"; rect: Rect; uids: number[] }
  | { kind: "path"; x: number; y: number; erase: boolean }
  | { kind: "remove"; uid: number | null }
  | { kind: "pick"; uid: number | null };

// ─── Ground ───────────────────────────────────────────────────────────────────

/** Cheap, stable pseudo-random number for a tile. */
const hash = (x: number, y: number, k = 0) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

const WILD = "#74b35a";
const WILD_2 = "#6eab54";

interface Cull {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function drawGround(ctx: Ctx, park: Park, s: number, c: Cull, showPlots: boolean) {
  // Sky and hedge above the park.
  const skyTop = toScreen(0, -TOP, 0, s).y;
  if (c.y0 < 0) {
    ctx.fillStyle = "#bfe6ff";
    ctx.fillRect(c.x0 * s, skyTop, (c.x1 - c.x0 + 1) * s, TOP * s);
    for (let x = Math.max(0, c.x0 - 1); x <= Math.min(COLS, c.x1 + 1); x += 0.6) {
      const r = s * (0.45 + hash(x, 0, 3) * 0.3);
      circle(ctx, x * s, TOP * s - r * 0.35, r, hash(x, 1) > 0.5 ? "#4ea64a" : "#5bb556");
    }
  }
  // Sidewalk below.
  if (c.y1 >= ROWS) {
    ctx.fillStyle = "#d9dde3";
    ctx.fillRect(c.x0 * s, (ROWS + TOP) * s, (c.x1 - c.x0 + 1) * s, BOTTOM * s);
  }

  const tx0 = Math.max(0, c.x0);
  const ty0 = Math.max(0, c.y0);
  const tx1 = Math.min(COLS - 1, c.x1);
  const ty1 = Math.min(ROWS - 1, c.y1);
  const isPath = (x: number, y: number) => inBounds(x, y) && park.paths[y * COLS + x] === 1;

  for (let y = ty0; y <= ty1; y++)
    for (let x = tx0; x <= tx1; x++) {
      const mine = owns(park, x, y);
      ctx.fillStyle = mine ? ((x + y) % 2 ? GRASS : GRASS_2) : (x + y) % 2 ? WILD : WILD_2;
      ctx.fillRect(x * s, (y + TOP) * s, s + 0.5, s + 0.5);
    }

  // Grass tufts (skipped when zoomed far out).
  if (s >= 14) {
    ctx.strokeStyle = "rgba(60,120,40,0.35)";
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath();
    for (let y = ty0; y <= ty1; y++)
      for (let x = tx0; x <= tx1; x++) {
        if (hash(x, y, 1) > 0.5 || isPath(x, y)) continue;
        const px = (x + hash(x, y, 2)) * s;
        const py = (y + TOP + hash(x, y, 4)) * s;
        ctx.moveTo(px - s * 0.05, py);
        ctx.lineTo(px - s * 0.08, py - s * 0.1);
        ctx.moveTo(px + s * 0.05, py);
        ctx.lineTo(px + s * 0.08, py - s * 0.1);
      }
    ctx.stroke();
  }

  // Paths, then a darker edge where each path stops, then pebbles.
  ctx.fillStyle = PATH;
  for (let y = ty0; y <= ty1; y++)
    for (let x = tx0; x <= tx1; x++) if (isPath(x, y)) ctx.fillRect(x * s, (y + TOP) * s, s + 0.5, s + 0.5);
  for (const [gx, gy] of GATE_TILES) ctx.fillRect(gx * s, (gy + TOP) * s, s + 0.5, s + 0.5);
  ctx.strokeStyle = PATH_EDGE;
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let y = ty0; y <= ty1; y++)
    for (let x = tx0; x <= tx1; x++) {
      if (!isPath(x, y)) continue;
      const px = x * s;
      const py = (y + TOP) * s;
      if (!isPath(x, y - 1)) (ctx.moveTo(px, py), ctx.lineTo(px + s, py));
      if (!isPath(x, y + 1)) (ctx.moveTo(px, py + s), ctx.lineTo(px + s, py + s));
      if (!isPath(x - 1, y)) (ctx.moveTo(px, py), ctx.lineTo(px, py + s));
      if (!isPath(x + 1, y)) (ctx.moveTo(px + s, py), ctx.lineTo(px + s, py + s));
    }
  ctx.stroke();
  if (s >= 14)
    for (let y = ty0; y <= ty1; y++)
      for (let x = tx0; x <= tx1; x++)
        if (isPath(x, y)) circle(ctx, (x + 0.2 + hash(x, y, 5) * 0.6) * s, (y + TOP + 0.2 + hash(x, y, 6) * 0.6) * s, s * 0.03, PATH_EDGE);

  // Plots for sale: a soft highlight so they're easy to find.
  const plots = buyablePlots(park);
  for (const p of plots) {
    const x = p.cx * CHUNK;
    const y = p.cy * CHUNK;
    if (x > c.x1 || x + CHUNK < c.x0 || y > c.y1 || y + CHUNK < c.y0) continue;
    ctx.fillStyle = showPlots ? "rgba(250,204,21,0.22)" : "rgba(255,255,255,0.06)";
    ctx.fillRect(x * s, (y + TOP) * s, CHUNK * s, CHUNK * s);
    if (showPlots) {
      ctx.strokeStyle = "#ca8a04";
      ctx.lineWidth = Math.max(2, s * 0.06);
      ctx.setLineDash([s * 0.3, s * 0.2]);
      ctx.strokeRect(x * s + 3, (y + TOP) * s + 3, CHUNK * s - 6, CHUNK * s - 6);
      ctx.setLineDash([]);
    }
  }
}

function picket(ctx: Ctx, x: number, baseY: number, s: number, h = 0.55) {
  const w = s * 0.16;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, baseY);
  ctx.lineTo(x - w / 2, baseY - h * s + w * 0.5);
  ctx.lineTo(x, baseY - h * s);
  ctx.lineTo(x + w / 2, baseY - h * s + w * 0.5);
  ctx.lineTo(x + w / 2, baseY);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ink(ctx, s, 0.6);
}

/** A run of picket fence along one tile edge (horizontal). */
function fenceH(ctx: Ctx, x: number, edgeY: number, s: number) {
  const base = (edgeY + TOP) * s + s * 0.05;
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(x * s, base - s * 0.43, s + 0.5, s * 0.07);
  ctx.fillRect(x * s, base - s * 0.25, s + 0.5, s * 0.07);
  picket(ctx, (x + 0.25) * s, base, s);
  picket(ctx, (x + 0.75) * s, base, s);
}

/** A side fence along one tile edge (vertical), seen from above. */
function fenceV(ctx: Ctx, edgeX: number, y: number, s: number) {
  const px = edgeX * s;
  const top = (y + TOP) * s;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(px - s * 0.05, top, s * 0.1, s + 0.5);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, s * 0.025);
  ctx.beginPath();
  ctx.moveTo(px - s * 0.05, top);
  ctx.lineTo(px - s * 0.05, top + s);
  ctx.moveTo(px + s * 0.05, top);
  ctx.lineTo(px + s * 0.05, top + s);
  ctx.stroke();
  // A little post at each tile.
  ctx.beginPath();
  ctx.roundRect(px - s * 0.08, top - s * 0.3, s * 0.16, s * 0.36, s * 0.04);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ink(ctx, s, 0.5);
}

function drawGate(ctx: Ctx, s: number, name: string) {
  const base = (ROWS + TOP) * s + s * 0.1;
  const l = GATE_TILES[0][0] * s;
  const r = (GATE_TILES[GATE_TILES.length - 1][0] + 1) * s;
  for (const px of [l, r]) {
    ctx.beginPath();
    ctx.roundRect(px - s * 0.1, base - s * 1.45, s * 0.2, s * 1.45, s * 0.05);
    ctx.fillStyle = "#ef4444";
    ctx.fill();
    ink(ctx, s, 0.8);
  }
  const signW = r - l + s * 1.2;
  const signH = s * 0.46;
  const sx = (l + r) / 2 - signW / 2;
  const sy = base - s * 1.8;
  ctx.beginPath();
  ctx.roundRect(sx, sy, signW, signH, s * 0.14);
  ctx.fillStyle = "#facc15";
  ctx.fill();
  ink(ctx, s, 0.8);
  ctx.fillStyle = INK;
  ctx.font = `700 ${Math.round(s * 0.26)}px Fredoka, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let label = name;
  while (ctx.measureText(label).width > signW - s * 0.2 && label.length > 3) label = label.slice(0, -2) + "…";
  ctx.fillText(label, (l + r) / 2, sy + signH / 2 + 1);
}

/** A wooden "for sale" sign in the middle of a plot. */
function drawSaleSign(ctx: Ctx, cx: number, cy: number, s: number, price: number, afford: boolean, big: boolean) {
  const k = big ? 1.25 : 1;
  const c = toScreen(cx * CHUNK + CHUNK / 2, cy * CHUNK + CHUNK / 2, 0, s);
  shadow(ctx, c.x, c.y, s * 0.4 * k, s * 0.12 * k, 0.2);
  ctx.fillStyle = WOOD;
  ctx.fillRect(c.x - s * 0.06 * k, c.y - s * 1.1 * k, s * 0.12 * k, s * 1.1 * k);
  const w = s * 2.3 * k;
  const h = s * 0.95 * k;
  ctx.beginPath();
  ctx.roundRect(c.x - w / 2, c.y - s * 1.1 * k - h, w, h, s * 0.12);
  ctx.fillStyle = afford ? "#fef3c7" : "#f1f5f9";
  ctx.fill();
  ink(ctx, s, 0.8);
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(s * 0.3 * k)}px Fredoka, system-ui, sans-serif`;
  ctx.fillText("Land for sale", c.x, c.y - s * 1.1 * k - h * 0.68);
  ctx.font = `700 ${Math.round(s * 0.32 * k)}px Fredoka, system-ui, sans-serif`;
  ctx.fillStyle = afford ? "#b45309" : "#64748b";
  ctx.fillText(`${price} 😊`, c.x, c.y - s * 1.1 * k - h * 0.28);
}

/** Where a plot's sign is, in world pixels, for tapping. */
export function plotAtPoint(park: Park, px: number, py: number, s: number) {
  for (const p of buyablePlots(park)) {
    const c = toScreen(p.cx * CHUNK + CHUNK / 2, p.cy * CHUNK + CHUNK / 2, 0, s);
    if (Math.abs(px - c.x) < s * 1.5 && py < c.y + s * 0.2 && py > c.y - s * 2.4) return p;
  }
  return null;
}

function drawSparkle(ctx: Ctx, x: number, y: number, s: number, t: number, ms: number) {
  const fade = ms > SPARKLE_MS - 2000 ? (SPARKLE_MS - ms) / 2000 : Math.min(1, ms / 250);
  const bob = Math.sin(t / 260) * 0.12;
  const p = toScreen(x, y, 0.55 + bob, s);
  ctx.save();
  ctx.globalAlpha = Math.max(0, fade) * (0.75 + 0.25 * Math.sin(t / 120));
  shadow(ctx, p.x, toScreen(x, y, 0, s).y, s * 0.18, s * 0.06, 0.18);
  ctx.fillStyle = "rgba(253,224,71,0.35)";
  ctx.beginPath();
  ctx.arc(p.x, p.y, s * 0.38, 0, TAU);
  ctx.fill();
  starPath(ctx, p.x, p.y, s * 0.24, -Math.PI / 2 + t / 900);
  ctx.fillStyle = "#facc15";
  ctx.fill();
  ink(ctx, s, 0.6);
  circle(ctx, p.x - s * 0.05, p.y - s * 0.06, s * 0.04, "#fff");
  ctx.restore();
}

/** Sparkle under a point (world pixels), if any. */
export function sparkleAtPoint(park: Park, px: number, py: number, s: number) {
  let best: { id: number; d: number } | null = null;
  for (const sp of park.sparkles) {
    const p = toScreen(sp.x, sp.y, 0.55, s);
    const d = Math.hypot(px - p.x, py - p.y);
    if (d < s * 0.6 && (!best || d < best.d)) best = { id: sp.id, d };
  }
  return best?.id ?? null;
}

// ─── Ice cream truck ──────────────────────────────────────────────────────────

const TRUCK_GROUND = ROWS + 1.05;
const TRUCK_H = 1.75;

function roundBox(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | number[], fill: string, s: number, k = 0.9) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ink(ctx, s, k);
}

function wheel(ctx: Ctx, x: number, y: number, s: number, spin: number) {
  const r = s * 0.27;
  circle(ctx, x, y, r, INK);
  circle(ctx, x, y, r * 0.55, "#e5e7eb");
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = Math.max(1, s * 0.03);
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * TAU) / 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5);
    ctx.stroke();
  }
}

/** One balloon on a string, tied at (hx, hy). Shapes: round, heart, star. */
export function drawBalloon(
  ctx: Ctx,
  hx: number,
  hy: number,
  bx: number,
  by: number,
  r: number,
  color: string,
  shape: "round" | "heart" | "star" = "round",
) {
  ctx.strokeStyle = "rgba(42,29,58,0.7)";
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.quadraticCurveTo((hx + bx) / 2 + r * 0.4, (hy + by) / 2, bx, by + r);
  ctx.stroke();
  ctx.beginPath();
  if (shape === "heart") {
    ctx.moveTo(bx, by + r);
    ctx.bezierCurveTo(bx - r * 1.6, by - r * 0.1, bx - r * 0.7, by - r * 1.3, bx, by - r * 0.45);
    ctx.bezierCurveTo(bx + r * 0.7, by - r * 1.3, bx + r * 1.6, by - r * 0.1, bx, by + r);
  } else if (shape === "star") {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.5 : r * 1.1;
      ctx.lineTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr);
    }
    ctx.closePath();
  } else {
    ctx.ellipse(bx, by, r * 0.85, r, 0, 0, TAU);
  }
  ctx.fillStyle = color;
  ctx.fill();
  ink(ctx, r * 2.2, 0.55);
  circle(ctx, bx - r * 0.3, by - r * 0.35, r * 0.18, "rgba(255,255,255,0.6)");
  // Little knot.
  ctx.beginPath();
  ctx.moveTo(bx - r * 0.14, by + r * 1.12);
  ctx.lineTo(bx, by + r * 0.92);
  ctx.lineTo(bx + r * 0.14, by + r * 1.12);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

const CART_BALLOONS = ["#ef4444", "#f59e0b", "#facc15", "#22c55e", "#3b82f6", "#a855f7", "#ec4899"];

function drawBalloonCart(ctx: Ctx, park: Park, s: number, t: number) {
  const tr = park.truck!;
  const moving = tr.phase !== "parked";
  const cx = (tr.x + TRUCK_W / 2) * s;
  const ground = (TRUCK_GROUND + TOP) * s;
  const bob = moving ? Math.sin(t * 0.03) * s * 0.02 : 0;
  shadow(ctx, cx, ground + s * 0.04, s * 1.3, s * 0.15, 0.22);
  // Balloons first, so the cart sits in front of their strings.
  const tie = { x: cx + s * 0.55, y: ground - s * 1.25 + bob };
  CART_BALLOONS.forEach((c, i) => {
    const a = -Math.PI / 2 + (i - 3) * 0.32;
    const sway = Math.sin(t * 0.002 + i) * s * 0.06;
    const len = s * (1.05 + (i % 3) * 0.22);
    drawBalloon(ctx, tie.x, tie.y, tie.x + Math.cos(a) * len + sway, tie.y + Math.sin(a) * len, s * 0.26, c, i === 2 ? "star" : i === 5 ? "heart" : "round");
  });
  // Pole.
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(tie.x, ground - s * 0.6 + bob);
  ctx.lineTo(tie.x, tie.y);
  ctx.stroke();
  // Cart box with stripes and a label.
  const bw = s * 2.1;
  const bx = cx - bw / 2;
  const by = ground - s * 0.95 + bob;
  roundBox(ctx, bx, by, bw, s * 0.62, s * 0.12, "#e0f2fe", s);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? "#38bdf8" : "#e0f2fe";
    ctx.fillRect(bx + s * 0.05 + (i * (bw - s * 0.1)) / 6, by + s * 0.4, (bw - s * 0.1) / 6, s * 0.16);
  }
  ctx.fillStyle = "#0c4a6e";
  ctx.font = `700 ${Math.max(7, Math.round(s * 0.2))}px Fredoka, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("BALLOONS", cx, by + s * 0.2);
  // Handle and wheels.
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(bx, by + s * 0.2);
  ctx.lineTo(bx - s * 0.35, by - s * 0.05);
  ctx.stroke();
  const spin = (tr.x * 2.2) % TAU;
  wheel(ctx, bx + s * 0.4, ground - s * 0.12, s, spin);
  wheel(ctx, bx + bw - s * 0.4, ground - s * 0.12, s, spin);
}

/** A little mail van with a big envelope on the side. */
function drawMailVan(ctx: Ctx, park: Park, s: number, t: number) {
  const tr = park.truck!;
  const moving = tr.phase !== "parked";
  const x0 = (tr.x + 0.3) * s;
  const w = (TRUCK_W - 0.6) * s;
  const ground = (TRUCK_GROUND + TOP) * s;
  const bob = moving ? Math.sin(t * 0.03) * s * 0.025 : 0;
  shadow(ctx, x0 + w / 2, ground + s * 0.04, w / 2 + s * 0.1, s * 0.15, 0.22);
  const top = ground - s * 1.4 + bob;
  roundBox(ctx, x0, top, w * 0.72, s * 1.15, [s * 0.18, s * 0.1, s * 0.06, s * 0.12], "#2563eb", s);
  roundBox(ctx, x0 + w * 0.7, top + s * 0.35, w * 0.3, s * 0.8, [s * 0.05, s * 0.3, s * 0.12, s * 0.04], "#3b82f6", s);
  roundBox(ctx, x0 + w * 0.76, top + s * 0.45, w * 0.17, s * 0.3, [s * 0.04, s * 0.18, s * 0.04, s * 0.04], "#bae6fd", s, 0.5);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(x0 + s * 0.04, top + s * 0.86, w - s * 0.08, s * 0.1);
  // Envelope on the side.
  const ex = x0 + w * 0.36 - s * 0.38;
  const ey = top + s * 0.2;
  roundBox(ctx, ex, ey, s * 0.76, s * 0.5, s * 0.05, "#ffffff", s, 0.6);
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(ex + s * 0.38, ey + s * 0.28);
  ctx.lineTo(ex + s * 0.76, ey);
  ink(ctx, s, 0.5);
  circle(ctx, ex + s * 0.38, ey + s * 0.3, s * 0.07, "#ef4444");
  // A wavy flag on the roof.
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, s * 0.04);
  ctx.beginPath();
  ctx.moveTo(x0 + s * 0.3, top);
  ctx.lineTo(x0 + s * 0.3, top - s * 0.55);
  ctx.stroke();
  const wave = Math.sin(t * 0.008) * s * 0.05;
  ctx.beginPath();
  ctx.moveTo(x0 + s * 0.3, top - s * 0.55);
  ctx.quadraticCurveTo(x0 + s * 0.5, top - s * 0.6 + wave, x0 + s * 0.7, top - s * 0.5);
  ctx.lineTo(x0 + s * 0.3, top - s * 0.32);
  ctx.closePath();
  ctx.fillStyle = "#ef4444";
  ctx.fill();
  ink(ctx, s, 0.4);
  const spin = (tr.x * 1.6) % TAU;
  wheel(ctx, x0 + s * 0.45, ground - s * 0.12, s, spin);
  wheel(ctx, x0 + w - s * 0.4, ground - s * 0.12, s, spin);
}

function drawTruck(ctx: Ctx, park: Park, s: number, t: number) {
  const tr = park.truck;
  if (!tr) return;
  if (tr.kind === "balloon") {
    drawBalloonCart(ctx, park, s, t);
    return;
  }
  if (tr.kind === "mail") {
    drawMailVan(ctx, park, s, t);
    return;
  }
  const moving = tr.phase !== "parked";
  const x0 = tr.x * s;
  const ground = (TRUCK_GROUND + TOP) * s;
  const bob = moving ? Math.sin(t * 0.03) * s * 0.025 : 0;
  shadow(ctx, x0 + (TRUCK_W * s) / 2, ground + s * 0.04, (TRUCK_W * s) / 2 + s * 0.1, s * 0.16, 0.22);

  const bodyW = 2.45 * s;
  const bodyTop = ground - s * 0.25 - s * 1.35 + bob;
  // Cab (front, facing right) with a big windshield.
  const cabX = x0 + bodyW - s * 0.1;
  const cabW = TRUCK_W * s - bodyW + s * 0.1;
  const cabTop = ground - s * 0.25 - s * 0.95 + bob;
  roundBox(ctx, cabX, cabTop, cabW, s * 0.95, [s * 0.1, s * 0.38, s * 0.12, s * 0.06], "#fde2f0", s);
  roundBox(ctx, cabX + cabW * 0.3, cabTop + s * 0.12, cabW * 0.55, s * 0.38, [s * 0.06, s * 0.25, s * 0.04, s * 0.04], "#bae6fd", s, 0.6);
  circle(ctx, cabX + cabW * 0.45, cabTop + s * 0.22, s * 0.05, "rgba(255,255,255,0.85)");
  // Headlight.
  circle(ctx, cabX + cabW - s * 0.08, cabTop + s * 0.68, s * 0.07, "#fde047");

  // Box with the serving window.
  roundBox(ctx, x0, bodyTop, bodyW, s * 1.35, s * 0.16, "#fffafc", s);
  ctx.fillStyle = "#f472b6";
  ctx.fillRect(x0 + s * 0.04, bodyTop + s * 1.0, bodyW - s * 0.08, s * 0.22);
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 ${Math.max(7, Math.round(s * 0.17))}px Fredoka, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("ICE CREAM", x0 + bodyW / 2, bodyTop + s * 1.115);
  // Window, a counter, and a striped awning.
  const wx = x0 + s * 0.3;
  const ww = bodyW - s * 0.6;
  const wy = bodyTop + s * 0.38;
  roundBox(ctx, wx, wy, ww, s * 0.5, s * 0.06, "#fef3c7", s, 0.6);
  // Little cones waiting on the shelf.
  for (let i = 0; i < 4; i++) {
    const cx = wx + ww * (0.18 + i * 0.21);
    const cy = wy + s * 0.32;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.06, cy);
    ctx.lineTo(cx, cy + s * 0.13);
    ctx.lineTo(cx + s * 0.06, cy);
    ctx.fillStyle = "#d97706";
    ctx.fill();
    circle(ctx, cx, cy - s * 0.03, s * 0.065, ["#f9a8d4", "#fef9c3", "#a7f3d0", "#c4b5fd"][i]);
  }
  ctx.fillStyle = "#e7c9a3";
  ctx.fillRect(wx - s * 0.06, wy + s * 0.46, ww + s * 0.12, s * 0.08);
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const ax = wx - s * 0.12 + ((ww + s * 0.24) * i) / stripes;
    const aw = (ww + s * 0.24) / stripes;
    ctx.beginPath();
    ctx.moveTo(ax, wy - s * 0.2);
    ctx.lineTo(ax + aw, wy - s * 0.2);
    ctx.lineTo(ax + aw, wy - s * 0.02);
    ctx.arc(ax + aw / 2, wy - s * 0.02, aw / 2, 0, Math.PI);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? "#ffffff" : "#f472b6";
    ctx.fill();
    ink(ctx, s, 0.4);
  }

  // Giant cone on the roof.
  const rc = { x: x0 + bodyW / 2, y: bodyTop - s * 0.05 };
  const wob = Math.sin(t * 0.004) * 0.08;
  ctx.save();
  ctx.translate(rc.x, rc.y);
  ctx.rotate(wob);
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, -s * 0.38);
  ctx.lineTo(0, 0);
  ctx.lineTo(s * 0.2, -s * 0.38);
  ctx.closePath();
  ctx.fillStyle = "#f59e0b";
  ctx.fill();
  ink(ctx, s, 0.6);
  ctx.beginPath();
  ctx.arc(0, -s * 0.48, s * 0.22, 0, TAU);
  ctx.fillStyle = "#f9a8d4";
  ctx.fill();
  ink(ctx, s, 0.6);
  ctx.beginPath();
  ctx.arc(0, -s * 0.72, s * 0.17, 0, TAU);
  ctx.fillStyle = "#fef3c7";
  ctx.fill();
  ink(ctx, s, 0.6);
  circle(ctx, s * 0.02, -s * 0.92, s * 0.065, "#ef4444");
  ctx.restore();

  // Wheels.
  const spin = (tr.x * 1.6) % TAU;
  wheel(ctx, x0 + s * 0.6, ground - s * 0.12, s, spin);
  wheel(ctx, x0 + TRUCK_W * s - s * 0.55, ground - s * 0.12, s, spin);

  // Music notes while it's parked.
  if (!moving) {
    ctx.font = `700 ${Math.round(s * 0.32)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    for (let i = 0; i < 2; i++) {
      const ph = ((t / 1600 + i * 0.5) % 1 + 1) % 1;
      ctx.globalAlpha = Math.sin(ph * Math.PI);
      ctx.fillStyle = i ? "#ec4899" : "#8b5cf6";
      ctx.fillText(i ? "♫" : "♪", rc.x + s * (0.55 + i * 0.25) + Math.sin(ph * 6) * s * 0.08, rc.y - s * 0.4 - ph * s * 0.9);
    }
    ctx.globalAlpha = 1;
  }
}

/** A bouncing "tap me" bubble over the parked truck. */
function drawTruckCall(ctx: Ctx, park: Park, s: number, t: number) {
  const tr = park.truck;
  if (!tr || tr.phase !== "parked" || tr.done) return;
  const cx = (tr.x + TRUCK_W / 2) * s;
  const y = (TRUCK_GROUND + TOP - TRUCK_H - 1.15) * s - Math.abs(Math.sin(t * 0.005)) * s * 0.15;
  const label = tr.kind === "balloon" ? "🎈 Tap me!" : tr.kind === "mail" ? "✉️ A postcard!" : "🍦 Tap me!";
  ctx.font = `700 ${Math.max(10, Math.round(s * 0.3))}px Fredoka, system-ui, sans-serif`;
  const w = ctx.measureText(label).width + s * 0.4;
  const h = s * 0.5;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, y - h / 2, w, h, h / 2);
  ctx.moveTo(cx - s * 0.1, y + h / 2 - 1);
  ctx.lineTo(cx, y + h / 2 + s * 0.14);
  ctx.lineTo(cx + s * 0.1, y + h / 2 - 1);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ink(ctx, s, 0.6, "#ec4899");
  ctx.fillStyle = "#be185d";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, cx, y + 1);
}

/** Is (px, py) — world pixels — on the ice cream truck? */
export function truckAtPoint(park: Park, px: number, py: number, s: number) {
  const tr = park.truck;
  if (!tr) return false;
  const x = px / s;
  const y = py / s - TOP;
  return x >= tr.x - 0.2 && x <= tr.x + TRUCK_W + 0.2 && y >= TRUCK_GROUND - TRUCK_H - 1.5 && y <= TRUCK_GROUND + 0.3;
}

/** 0 by day, up to about 0.45 in the middle of the night. */
export function nightness(park: Park) {
  const phase = (park.time % DAY_MS) / DAY_MS;
  if (phase < 0.6) return 0;
  return Math.sin(((phase - 0.6) / 0.4) * Math.PI) * 0.45;
}

function drawNight(ctx: Ctx, park: Park, s: number, c: Cull, t: number) {
  const n = nightness(park);
  if (n <= 0.01) return;
  const x0 = c.x0 * s;
  const y0 = (c.y0 + TOP) * s;
  const w = (c.x1 - c.x0 + 1) * s;
  const h = (c.y1 - c.y0 + 1) * s;
  ctx.fillStyle = `rgba(18,22,70,${n})`;
  ctx.fillRect(x0, y0, w, h);
  // Stars in the sky.
  if (c.y0 < 0) {
    for (let i = 0; i < COLS; i++) {
      if (hash(i, 9) > 0.45) continue;
      const sx = (i + hash(i, 2)) * s;
      const sy = (hash(i, 3) * TOP * 0.7) * s;
      circle(ctx, sx, sy, s * 0.04 * (0.6 + 0.4 * Math.sin(t / 500 + i)), `rgba(255,255,255,${n * 2})`);
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const k = n / 0.45;
  for (const p of park.pieces) {
    if (p.type !== "lamp") continue;
    const head = toScreen(p.x + 0.5, p.y + 0.6, 2.0, s);
    const foot = toScreen(p.x + 0.5, p.y + 0.6, 0, s);
    const g = ctx.createRadialGradient(foot.x, foot.y, 0, foot.x, foot.y, s * 2.6);
    g.addColorStop(0, `rgba(255,214,120,${0.45 * k})`);
    g.addColorStop(1, "rgba(255,214,120,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(foot.x, foot.y, s * 2.6, s * 1.9, 0, 0, TAU);
    ctx.fill();
    const g2 = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, s * 0.8);
    g2.addColorStop(0, `rgba(255,236,170,${0.7 * k})`);
    g2.addColorStop(1, "rgba(255,236,170,0)");
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(head.x, head.y, s * 0.8, 0, TAU);
    ctx.fill();
  }
  // Fireflies drifting over the grass.
  for (let i = 0; i < 40; i++) {
    const fx = c.x0 + hash(i, 1, 7) * (c.x1 - c.x0 + 1) + Math.sin(t / 1300 + i) * 0.6;
    const fy = c.y0 + hash(i, 2, 7) * (c.y1 - c.y0 + 1) + Math.cos(t / 1700 + i * 2) * 0.5;
    if (!owns(park, Math.floor(fx), Math.floor(fy))) continue;
    const p = toScreen(fx, fy, 0.8, s);
    const a = (0.5 + 0.5 * Math.sin(t / 300 + i * 3)) * k;
    circle(ctx, p.x, p.y, s * 0.05, `rgba(220,255,120,${a})`);
  }
  ctx.restore();
}

// ─── Pieces ───────────────────────────────────────────────────────────────────

type P3 = { x: number; y: number; z: number };

/** A post from the ground up to height z, at local point (x, y). */
function post(ctx: Ctx, o: P3, x: number, y: number, z: number, s: number, color: string, w = 0.09) {
  const a = toScreen(o.x + x, o.y + y, 0, s);
  const b = toScreen(o.x + x, o.y + y, z, s);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = INK;
  ctx.lineWidth = s * w + Math.max(2, s * 0.05);
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = s * w;
  ctx.stroke();
}

function bar(ctx: Ctx, o: P3, a: P3, b: P3, s: number, color: string, w = 0.08) {
  const p = toScreen(o.x + a.x, o.y + a.y, a.z, s);
  const q = toScreen(o.x + b.x, o.y + b.y, b.z, s);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(q.x, q.y);
  ctx.lineCap = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = s * w + Math.max(2, s * 0.05);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = s * w;
  ctx.stroke();
}

function groundShadow(ctx: Ctx, o: P3, x: number, y: number, w: number, h: number, s: number, a = 0.18) {
  const c = toScreen(o.x + x, o.y + y, 0, s);
  shadow(ctx, c.x, c.y, (w * s) / 2, (h * s) / 2, a);
}

/** The slide grows with each upgrade: spiral, taller spiral, then three chutes. */
function drawSlide(ctx: Ctx, o: P3, s: number, level: number) {
  if (level <= 0) return drawPlainSlide(ctx, o, s);
  if (level >= 3) return drawMultiSlide(ctx, o, s);
  return drawSpiralSlide(ctx, o, s, level);
}

/** Tower with a deck, roof and front ladder, shared by the upgraded slides. */
function slideTower(ctx: Ctx, o: P3, s: number, H: number, x0: number, x1: number, roof: string, flag: boolean) {
  post(ctx, o, x0 + 0.05, 0.25, H + 0.45, s, "#38bdf8");
  post(ctx, o, x1 - 0.05, 0.25, H + 0.45, s, "#38bdf8");
  const d0 = toScreen(o.x + x0, o.y + 0.2, H, s);
  ctx.beginPath();
  ctx.roundRect(d0.x, d0.y, (x1 - x0) * s, 0.9 * s, s * 0.08);
  ctx.fillStyle = "#fde68a";
  ctx.fill();
  ink(ctx, s, 0.8);
  const mid = (x0 + x1) / 2;
  const r0 = toScreen(o.x + mid, o.y + 0.25, H + 0.95, s);
  const half = (x1 - x0) / 2 + 0.05;
  ctx.beginPath();
  ctx.moveTo(r0.x, r0.y);
  ctx.lineTo(r0.x - half * s, r0.y + 0.42 * s);
  ctx.lineTo(r0.x + half * s, r0.y + 0.42 * s);
  ctx.closePath();
  ctx.fillStyle = roof;
  ctx.fill();
  ink(ctx, s, 0.8);
  if (flag) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.25, s * 0.035);
    ctx.beginPath();
    ctx.moveTo(r0.x, r0.y);
    ctx.lineTo(r0.x, r0.y - 0.45 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r0.x, r0.y - 0.45 * s);
    ctx.lineTo(r0.x + 0.32 * s, r0.y - 0.36 * s);
    ctx.lineTo(r0.x, r0.y - 0.26 * s);
    ctx.closePath();
    ctx.fillStyle = "#facc15";
    ctx.fill();
    ink(ctx, s, 0.5);
  }
  post(ctx, o, x0 + 0.05, 1.05, H + 0.45, s, "#38bdf8");
  post(ctx, o, x1 - 0.05, 1.05, H + 0.45, s, "#38bdf8");
  for (const x of [0.35, 0.75]) bar(ctx, o, { x, y: 1.3, z: 0 }, { x, y: 1.1, z: H }, s, METAL, 0.05);
  const rungs = Math.round(H * 3);
  for (let i = 1; i < rungs; i++) {
    const t = i / rungs;
    bar(ctx, o, { x: 0.35, y: 1.3 - 0.2 * t, z: H * t }, { x: 0.75, y: 1.3 - 0.2 * t, z: H * t }, s, METAL, 0.04);
  }
}

function drawSpiralSlide(ctx: Ctx, o: P3, s: number, level: number) {
  const { H, turns, cx, cy, r, a0 } = spiralSpec(level);
  groundShadow(ctx, o, 0.55, 0.7, 1.0, 0.9, s);
  groundShadow(ctx, o, cx, cy + 0.2, 1.3, 1.0, s, 0.14);
  // The pole and tower go behind the front half of the spiral.
  const steps = Math.round(turns * 20);
  const seg: { a: number; b: number; i: number; z0: number; z1: number; depth: number }[] = [];
  for (let i = 0; i < steps; i++) {
    const a = a0 + (i / steps) * turns * TAU;
    const b = a0 + ((i + 1) / steps) * turns * TAU;
    const z0 = H - (i / steps) * (H - 0.1);
    const z1 = H - ((i + 1) / steps) * (H - 0.1);
    seg.push({ a, b, i, z0, z1, depth: Math.sin((a + b) / 2) });
  }
  const colors = level >= 2 ? ["#a855f7", "#facc15"] : [PIECES.slide.color, PIECES.slide.color];
  const pt = (ang: number, rad: number, z: number) => toScreen(o.x + cx + Math.cos(ang) * rad, o.y + cy + Math.sin(ang) * rad * 0.8, z, s);
  const drawSeg = (g: (typeof seg)[number]) => {
    const ri = r * 0.35;
    const ro = r * 1.25;
    const p1 = pt(g.a, ri, g.z0);
    const p2 = pt(g.a, ro, g.z0);
    const p3 = pt(g.b, ro, g.z1);
    const p4 = pt(g.b, ri, g.z1);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    const c = colors[Math.floor(g.i / 5) % 2];
    ctx.fillStyle = g.depth < 0 ? shadeHex(c, -0.15) : c;
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 1;
    ctx.stroke();
    // Outline only the outer rim so the chute reads as one smooth curve.
    ctx.beginPath();
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.25, s * 0.042 * 0.7);
    ctx.stroke();
  };
  for (const g of seg) if (g.depth < 0) drawSeg(g);
  post(ctx, o, cx, cy, H + 0.2, s, "#38bdf8", 0.11);
  slideTower(ctx, o, s, H, 0.1, 1.0, level >= 2 ? "#a855f7" : "#ef4444", level >= 2);
  for (const g of seg) if (g.depth >= 0) drawSeg(g);
  // Run-out at the bottom.
  const end = pt(a0 + turns * TAU, r * 0.8, 0.1);
  ctx.beginPath();
  ctx.ellipse(end.x, end.y + s * 0.18, s * 0.26, s * 0.12, 0, 0, TAU);
  ctx.fillStyle = colors[0];
  ctx.fill();
  ink(ctx, s, 0.6);
}

function drawMultiSlide(ctx: Ctx, o: P3, s: number) {
  const H = MULTI_H;
  groundShadow(ctx, o, 1.0, 0.7, 1.9, 0.9, s);
  groundShadow(ctx, o, 1.36, 1.9, 1.2, 2.4, s, 0.12);
  slideTower(ctx, o, s, H, 0.1, 1.9, "#ef4444", true);
  const cols = ["#ef4444", "#facc15", "#3b82f6"];
  MULTI_LANES.forEach((lx, i) => {
    const w = 0.17;
    const wavy = i === 1;
    const pts: { l: { x: number; y: number }; r: { x: number; y: number } }[] = [];
    const n = 16;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const y = 1.0 + t * 1.95;
      let z = H * (1 - t) ** 1.3 + 0.08;
      if (wavy) z += Math.sin(t * Math.PI * 3) * 0.18 * (1 - t);
      pts.push({ l: toScreen(o.x + lx - w, o.y + y, z, s), r: toScreen(o.x + lx + w, o.y + y, z, s) });
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].l.x, pts[0].l.y);
    for (const p of pts) ctx.lineTo(p.l.x, p.l.y);
    for (let k = pts.length - 1; k >= 0; k--) ctx.lineTo(pts[k].r.x, pts[k].r.y);
    ctx.closePath();
    ctx.fillStyle = cols[i];
    ctx.fill();
    ink(ctx, s, 0.8);
    ctx.beginPath();
    ctx.moveTo((pts[0].l.x + pts[0].r.x) / 2, pts[0].l.y + 2);
    for (const p of pts.slice(1, -2)) ctx.lineTo((p.l.x + p.r.x) / 2, p.l.y);
    ctx.strokeStyle = shadeHex(cols[i], 0.45);
    ctx.lineWidth = s * 0.06;
    ctx.stroke();
  });
}

function drawPlainSlide(ctx: Ctx, o: P3, s: number) {
  const C = PIECES.slide.color;
  groundShadow(ctx, o, 0.55, 0.7, 1.0, 0.9, s);
  groundShadow(ctx, o, 1.45, 1.8, 0.8, 2.4, s, 0.12);
  const H = 1.35;
  // Back posts, deck, front posts.
  post(ctx, o, 0.15, 0.25, H + 0.45, s, "#38bdf8");
  post(ctx, o, 0.95, 0.25, H + 0.45, s, "#38bdf8");
  const d0 = toScreen(o.x + 0.1, o.y + 0.2, H, s);
  ctx.beginPath();
  ctx.roundRect(d0.x, d0.y, 0.9 * s, 0.9 * s, s * 0.08);
  ctx.fillStyle = "#fde68a";
  ctx.fill();
  ink(ctx, s, 0.8);
  // Little roof.
  const r0 = toScreen(o.x + 0.55, o.y + 0.25, H + 0.95, s);
  ctx.beginPath();
  ctx.moveTo(r0.x, r0.y);
  ctx.lineTo(r0.x - 0.55 * s, r0.y + 0.42 * s);
  ctx.lineTo(r0.x + 0.55 * s, r0.y + 0.42 * s);
  ctx.closePath();
  ctx.fillStyle = "#ef4444";
  ctx.fill();
  ink(ctx, s, 0.8);
  post(ctx, o, 0.15, 1.05, H + 0.45, s, "#38bdf8");
  post(ctx, o, 0.95, 1.05, H + 0.45, s, "#38bdf8");
  // Ladder on the front of the tower.
  for (const x of [0.35, 0.75]) bar(ctx, o, { x, y: 1.3, z: 0 }, { x, y: 1.1, z: H }, s, METAL, 0.05);
  for (let i = 1; i <= 4; i++) {
    const t = i / 5;
    bar(ctx, o, { x: 0.35, y: 1.3 - 0.2 * t, z: H * t }, { x: 0.75, y: 1.3 - 0.2 * t, z: H * t }, s, METAL, 0.04);
  }
  // Chute.
  const tl = toScreen(o.x + 1.1, o.y + 0.65, H, s);
  const tr = toScreen(o.x + 1.8, o.y + 0.65, H, s);
  const bl = toScreen(o.x + 1.1, o.y + 2.95, 0.12, s);
  const br = toScreen(o.x + 1.8, o.y + 2.95, 0.12, s);
  const lipL = toScreen(o.x + 1.1, o.y + 3.0, 0.05, s);
  const lipR = toScreen(o.x + 1.8, o.y + 3.0, 0.05, s);
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.bezierCurveTo(br.x, br.y - s * 0.6, br.x, br.y, lipR.x, lipR.y);
  ctx.lineTo(lipL.x, lipL.y);
  ctx.bezierCurveTo(bl.x, bl.y, bl.x, bl.y - s * 0.6, tl.x, tl.y);
  ctx.closePath();
  ctx.fillStyle = C;
  ctx.fill();
  ink(ctx, s, 0.9);
  // Shine strip down the middle.
  ctx.beginPath();
  ctx.moveTo((tl.x + tr.x) / 2 - s * 0.08, tl.y + s * 0.1);
  ctx.bezierCurveTo((bl.x + br.x) / 2 - s * 0.08, bl.y - s * 0.6, (bl.x + br.x) / 2 - s * 0.08, bl.y, (lipL.x + lipR.x) / 2 - s * 0.08, lipL.y - s * 0.08);
  ctx.strokeStyle = shadeHex(C, 0.45);
  ctx.lineWidth = s * 0.1;
  ctx.stroke();
  // Side rails.
  for (const x of [1.1, 1.8]) {
    const a = toScreen(o.x + x, o.y + 0.65, H + 0.12, s);
    const b = toScreen(o.x + x, o.y + 2.6, 0.32, s);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = shadeHex(C, -0.25);
    ctx.lineWidth = s * 0.07;
    ctx.stroke();
  }
}

function drawSwings(ctx: Ctx, o: P3, s: number, park: Park | null, piece: Piece | null) {
  const C = PIECES.swings.color;
  groundShadow(ctx, o, 1.5, 1.15, 2.8, 1.0, s);
  const TOPZ = 1.65;
  // Back legs.
  for (const x of [0.12, 2.88]) bar(ctx, o, { x, y: 0.7, z: 0 }, { x, y: 1.15, z: TOPZ }, s, C, 0.1);
  bar(ctx, o, { x: 0.12, y: 1.15, z: TOPZ }, { x: 2.88, y: 1.15, z: TOPZ }, s, shadeHex(C, -0.15), 0.11);
  // Chains and seats.
  for (let slot = 0; slot < 2; slot++) {
    const sx = 0.9 + slot * 1.2;
    const top = toScreen(o.x + sx, o.y + 1.15, TOPZ, s);
    const uid = piece?.users[slot];
    const kid = park && uid != null ? kidById(park, uid) : null;
    let seat: { x: number; y: number };
    if (kid && (kid.state === "play" || kid.state === "board" || kid.state === "wait")) {
      seat = toScreen(kid.x, kid.y, kid.z - 0.02, s);
    } else {
      const sway = park ? Math.sin(park.time / 900 + slot) * 0.06 : 0;
      seat = toScreen(o.x + sx, o.y + 1.15 + sway, 0.35, s);
    }
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = Math.max(1, s * 0.035);
    for (const dx of [-0.17, 0.17]) {
      ctx.beginPath();
      ctx.moveTo(top.x + dx * s, top.y);
      ctx.lineTo(seat.x + dx * s, seat.y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.roundRect(seat.x - s * 0.22, seat.y - s * 0.05, s * 0.44, s * 0.12, s * 0.05);
    ctx.fillStyle = "#1f2937";
    ctx.fill();
  }
  // Front legs.
  for (const x of [0.12, 2.88]) bar(ctx, o, { x, y: 1.6, z: 0 }, { x, y: 1.15, z: TOPZ }, s, C, 0.1);
}

function drawJungle(ctx: Ctx, o: P3, s: number) {
  const A = PIECES.jungle.color;
  const B = "#facc15";
  groundShadow(ctx, o, 1.5, 1.5, 3.0, 2.6, s);
  const back = [
    [0.2, 0.3],
    [1.5, 0.3],
    [2.8, 0.3],
  ];
  const front = [
    [0.2, 2.6],
    [1.5, 2.6],
    [2.8, 2.6],
  ];
  for (const [x, y] of back) post(ctx, o, x, y, 1.1, s, A);
  for (const z of [0.55, 1.1]) {
    bar(ctx, o, { x: 0.2, y: 0.3, z }, { x: 2.8, y: 0.3, z }, s, B, 0.07);
  }
  // Middle tower.
  post(ctx, o, 1.1, 1.3, 2.0, s, A);
  post(ctx, o, 1.9, 1.3, 2.0, s, A);
  const deck = toScreen(o.x + 1.05, o.y + 1.15, 1.9, s);
  ctx.beginPath();
  ctx.roundRect(deck.x, deck.y, 0.9 * s, 0.8 * s, s * 0.08);
  ctx.fillStyle = "#fb923c";
  ctx.fill();
  ink(ctx, s, 0.7);
  // Flag.
  const f0 = toScreen(o.x + 1.5, o.y + 1.2, 1.9, s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.beginPath();
  ctx.moveTo(f0.x, f0.y);
  ctx.lineTo(f0.x, f0.y - s * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(f0.x, f0.y - s * 0.7);
  ctx.lineTo(f0.x + s * 0.4, f0.y - s * 0.58);
  ctx.lineTo(f0.x, f0.y - s * 0.46);
  ctx.closePath();
  ctx.fillStyle = "#ef4444";
  ctx.fill();
  ink(ctx, s, 0.5);
  post(ctx, o, 1.1, 2.0, 2.0, s, A);
  post(ctx, o, 1.9, 2.0, 2.0, s, A);
  // Side ladders.
  for (const x of [0.2, 2.8]) {
    bar(ctx, o, { x, y: 0.3, z: 0.55 }, { x, y: 2.6, z: 0.55 }, s, B, 0.07);
    bar(ctx, o, { x, y: 0.3, z: 1.1 }, { x, y: 2.6, z: 1.1 }, s, B, 0.07);
  }
  for (const [x, y] of front) post(ctx, o, x, y, 1.1, s, A);
  for (const z of [0.55, 1.1]) bar(ctx, o, { x: 0.2, y: 2.6, z }, { x: 2.8, y: 2.6, z }, s, B, 0.07);
}

function drawSandbox(ctx: Ctx, o: P3, s: number) {
  const p = toScreen(o.x + 0.05, o.y + 0.05, 0.12, s);
  ctx.beginPath();
  ctx.roundRect(p.x, p.y, 1.9 * s, 1.9 * s + 0.12 * s, s * 0.18);
  ctx.fillStyle = WOOD;
  ctx.fill();
  ink(ctx, s, 0.8);
  ctx.beginPath();
  ctx.roundRect(p.x + s * 0.14, p.y + s * 0.14, 1.62 * s, 1.62 * s, s * 0.1);
  ctx.fillStyle = "#fcd98b";
  ctx.fill();
  const rng = mulberry32(o.x * 31 + o.y);
  for (let i = 0; i < 26; i++) circle(ctx, p.x + s * (0.25 + rng() * 1.4), p.y + s * (0.25 + rng() * 1.4), s * 0.025, "#e9b960");
  // Castle.
  const c = toScreen(o.x + 1.45, o.y + 0.55, 0.12, s);
  ctx.fillStyle = "#e9b960";
  ctx.beginPath();
  ctx.roundRect(c.x - s * 0.22, c.y - s * 0.2, s * 0.44, s * 0.3, s * 0.04);
  ctx.fill();
  ink(ctx, s, 0.5);
  for (const dx of [-0.16, 0, 0.16]) {
    ctx.beginPath();
    ctx.rect(c.x + dx * s - s * 0.05, c.y - s * 0.3, s * 0.1, s * 0.12);
    ctx.fill();
    ink(ctx, s, 0.4);
  }
  // Bucket.
  const b = toScreen(o.x + 0.45, o.y + 1.45, 0.12, s);
  ctx.beginPath();
  ctx.moveTo(b.x - s * 0.13, b.y - s * 0.22);
  ctx.lineTo(b.x + s * 0.13, b.y - s * 0.22);
  ctx.lineTo(b.x + s * 0.1, b.y);
  ctx.lineTo(b.x - s * 0.1, b.y);
  ctx.closePath();
  ctx.fillStyle = "#3b82f6";
  ctx.fill();
  ink(ctx, s, 0.5);
}

function drawSeesaw(ctx: Ctx, o: P3, s: number, park: Park | null, piece: Piece | null) {
  groundShadow(ctx, o, 1.5, 0.6, 2.8, 0.5, s);
  // End heights follow the riders.
  let zl = 0.08;
  let zr = 0.55;
  if (park && piece) {
    const riders = piece.users.map((u) => (u != null ? kidById(park, u) : null));
    const on = (k: Kid | null | undefined) => k && (k.state === "play" || k.state === "wait");
    const l = riders[0];
    const r = riders[1];
    if (on(l) && on(r)) {
      zl = Math.max(0.05, l!.z - 0.22);
      zr = Math.max(0.05, r!.z - 0.22);
    } else if (on(r)) {
      zl = 0.55;
      zr = 0.08;
    }
  }
  const pivot = toScreen(o.x + 1.5, o.y + 0.62, 0, s);
  ctx.beginPath();
  ctx.moveTo(pivot.x - s * 0.22, pivot.y);
  ctx.lineTo(pivot.x, pivot.y - s * 0.34);
  ctx.lineTo(pivot.x + s * 0.22, pivot.y);
  ctx.closePath();
  ctx.fillStyle = METAL;
  ctx.fill();
  ink(ctx, s, 0.7);
  const a = toScreen(o.x + 0.15, o.y + 0.6, zl, s);
  const b = toScreen(o.x + 2.85, o.y + 0.6, zr, s);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineCap = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = s * 0.2 + 3;
  ctx.stroke();
  ctx.strokeStyle = PIECES.seesaw.color;
  ctx.lineWidth = s * 0.2;
  ctx.stroke();
  // Handles.
  for (const [x, z] of [
    [0.6, zl + (zr - zl) * (0.45 / 2.7)],
    [2.4, zl + (zr - zl) * (2.25 / 2.7)],
  ]) {
    const h = toScreen(o.x + x, o.y + 0.6, z, s);
    ctx.beginPath();
    ctx.moveTo(h.x, h.y);
    ctx.lineTo(h.x, h.y - s * 0.25);
    ctx.lineTo(h.x + (x < 1.5 ? -1 : 1) * s * 0.1, h.y - s * 0.25);
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = s * 0.06;
    ctx.stroke();
  }
}

function drawBench(ctx: Ctx, o: P3, s: number) {
  groundShadow(ctx, o, 1, 0.65, 1.8, 0.4, s);
  for (const x of [0.25, 1.75]) post(ctx, o, x, 0.7, 0.28, s, "#475569", 0.07);
  for (const x of [0.25, 1.75]) post(ctx, o, x, 0.3, 0.75, s, "#475569", 0.07);
  for (const z of [0.5, 0.68]) {
    const a = toScreen(o.x + 0.1, o.y + 0.3, z, s);
    ctx.beginPath();
    ctx.roundRect(a.x, a.y - s * 0.07, 1.8 * s, s * 0.13, s * 0.04);
    ctx.fillStyle = WOOD;
    ctx.fill();
    ink(ctx, s, 0.6);
  }
  const seat = toScreen(o.x + 0.1, o.y + 0.35, 0.28, s);
  ctx.beginPath();
  ctx.roundRect(seat.x, seat.y, 1.8 * s, 0.42 * s, s * 0.05);
  ctx.fillStyle = shadeHex(WOOD, 0.12);
  ctx.fill();
  ink(ctx, s, 0.6);
}

function drawSpring(ctx: Ctx, o: P3, s: number, park: Park | null, piece: Piece | null) {
  groundShadow(ctx, o, 0.5, 0.65, 0.8, 0.4, s);
  let lean = 0;
  let lift = 0;
  if (park && piece) {
    const k = piece.users[0] != null ? kidById(park, piece.users[0]!) : null;
    if (k && k.state === "play") {
      lean = (k.x - (o.x + 0.5)) * 1.4;
      lift = Math.max(0, k.z - 0.35);
    }
  }
  const base = toScreen(o.x + 0.5, o.y + 0.65, 0, s);
  // Coil.
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.beginPath();
  const top = 0.3 + lift;
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    ctx.lineTo(base.x + Math.sin(t * TAU * 3) * s * 0.1 + lean * t * s * 0.3, base.y - t * top * s);
  }
  ctx.stroke();
  // Duck.
  const c = { x: base.x + lean * s * 0.3, y: base.y - top * s - s * 0.12 };
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, s * 0.36, s * 0.2, 0, 0, TAU);
  ctx.fillStyle = PIECES.spring.color;
  ctx.fill();
  ink(ctx, s, 0.7);
  ctx.beginPath();
  ctx.arc(c.x + s * 0.24, c.y - s * 0.28, s * 0.15, 0, TAU);
  ctx.fill();
  ink(ctx, s, 0.7);
  ctx.beginPath();
  ctx.ellipse(c.x + s * 0.42, c.y - s * 0.26, s * 0.09, s * 0.05, 0, 0, TAU);
  ctx.fillStyle = "#fb923c";
  ctx.fill();
  ink(ctx, s, 0.5);
  circle(ctx, c.x + s * 0.28, c.y - s * 0.32, s * 0.03, INK);
}

function drawMerry(ctx: Ctx, o: P3, s: number, piece: Piece | null) {
  const spin = piece?.spin ?? 0;
  const c = toScreen(o.x + 1, o.y + 1, 0, s);
  shadow(ctx, c.x, c.y + s * 0.05, s * 0.95, s * 0.72, 0.2);
  const top = toScreen(o.x + 1, o.y + 1, 0.18, s);
  // Rim.
  ctx.beginPath();
  ctx.ellipse(top.x, top.y + s * 0.1, s * 0.92, s * 0.7, 0, 0, TAU);
  ctx.fillStyle = shadeHex(PIECES.merry.color, -0.3);
  ctx.fill();
  ink(ctx, s, 0.7);
  const colors = [PIECES.merry.color, "#facc15", "#3b82f6", "#22c55e"];
  for (let i = 0; i < 8; i++) {
    const a0 = spin + (i * TAU) / 8;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.ellipse(top.x, top.y, s * 0.9, s * 0.68, 0, a0, a0 + TAU / 8);
    ctx.closePath();
    ctx.fillStyle = colors[i % 4];
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(top.x, top.y, s * 0.9, s * 0.68, 0, 0, TAU);
  ink(ctx, s, 0.7);
  // Handle bars.
  const hub = toScreen(o.x + 1, o.y + 1, 0.85, s);
  for (let i = 0; i < 4; i++) {
    const a = spin + (i * TAU) / 4 + TAU / 8;
    const end = { x: top.x + Math.cos(a) * s * 0.7, y: top.y + Math.sin(a) * s * 0.53 };
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(end.x, end.y - s * 0.45);
    ctx.lineTo(hub.x, hub.y);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = s * 0.05;
    ctx.stroke();
  }
  circle(ctx, hub.x, hub.y, s * 0.1, "#facc15");
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, s * 0.1, 0, TAU);
  ink(ctx, s, 0.5);
}

function drawFountain(ctx: Ctx, o: P3, s: number, t: number) {
  groundShadow(ctx, o, 0.5, 0.55, 0.7, 0.4, s);
  const base = toScreen(o.x + 0.5, o.y + 0.55, 0, s);
  ctx.beginPath();
  ctx.roundRect(base.x - s * 0.13, base.y - s * 0.6, s * 0.26, s * 0.6, s * 0.05);
  ctx.fillStyle = "#cbd5e1";
  ctx.fill();
  ink(ctx, s, 0.6);
  ctx.beginPath();
  ctx.ellipse(base.x, base.y - s * 0.62, s * 0.3, s * 0.14, 0, 0, TAU);
  ctx.fillStyle = "#e2e8f0";
  ctx.fill();
  ink(ctx, s, 0.6);
  ctx.beginPath();
  ctx.ellipse(base.x, base.y - s * 0.63, s * 0.2, s * 0.08, 0, 0, TAU);
  ctx.fillStyle = "#67e8f9";
  ctx.fill();
  // Water arc.
  const h = 0.2 + Math.sin(t / 300) * 0.03;
  ctx.beginPath();
  ctx.moveTo(base.x - s * 0.05, base.y - s * 0.65);
  ctx.quadraticCurveTo(base.x + s * 0.05, base.y - s * (0.65 + h * 2), base.x + s * 0.18, base.y - s * 0.66);
  ctx.strokeStyle = "rgba(14,165,233,0.8)";
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.stroke();
}

function drawTree(ctx: Ctx, o: P3, s: number, t: number) {
  groundShadow(ctx, o, 0.5, 0.6, 1.3, 0.6, s, 0.22);
  const base = toScreen(o.x + 0.5, o.y + 0.6, 0, s);
  ctx.beginPath();
  ctx.roundRect(base.x - s * 0.1, base.y - s * 0.9, s * 0.2, s * 0.9, s * 0.05);
  ctx.fillStyle = "#92400e";
  ctx.fill();
  ink(ctx, s, 0.6);
  const sway = Math.sin(t / 1400 + o.x) * s * 0.02;
  const blobs = [
    [0, -1.55, 0.5],
    [-0.32, -1.2, 0.38],
    [0.32, -1.2, 0.38],
    [0, -1.05, 0.42],
  ];
  for (const [dx, dy, r] of blobs) {
    ctx.beginPath();
    ctx.arc(base.x + dx * s + sway, base.y + dy * s, r * s, 0, TAU);
    ctx.fillStyle = PIECES.tree.color;
    ctx.fill();
    ink(ctx, s, 0.6);
  }
  for (const [dx, dy, r] of blobs) circle(ctx, base.x + dx * s + sway - r * s * 0.3, base.y + dy * s - r * s * 0.3, r * s * 0.35, "#4ade80");
  // Apples.
  circle(ctx, base.x - s * 0.2 + sway, base.y - s * 1.3, s * 0.06, "#ef4444");
  circle(ctx, base.x + s * 0.25 + sway, base.y - s * 1.1, s * 0.06, "#ef4444");
}

function drawFlowers(ctx: Ctx, o: P3, s: number) {
  const base = toScreen(o.x + 0.5, o.y + 0.55, 0, s);
  ctx.beginPath();
  ctx.ellipse(base.x, base.y - s * 0.12, s * 0.42, s * 0.28, 0, 0, TAU);
  ctx.fillStyle = "#4ade80";
  ctx.fill();
  ink(ctx, s, 0.6);
  const rng = mulberry32(o.x * 13 + o.y * 7);
  const cols = ["#ec4899", "#f97316", "#facc15", "#a855f7", "#ffffff"];
  for (let i = 0; i < 6; i++) {
    const x = base.x + (rng() - 0.5) * s * 0.6;
    const y = base.y - s * 0.12 + (rng() - 0.5) * s * 0.35;
    const c = cols[Math.floor(rng() * cols.length)];
    for (let p = 0; p < 5; p++) {
      const a = (p * TAU) / 5;
      circle(ctx, x + Math.cos(a) * s * 0.06, y + Math.sin(a) * s * 0.06, s * 0.05, c);
    }
    circle(ctx, x, y, s * 0.035, "#facc15");
  }
}

function drawHopscotch(ctx: Ctx, o: P3, s: number) {
  const nums = [1, 2, 3, 4, 5, 6];
  for (let i = 0; i < nums.length; i++) {
    const y = 2.55 - i * 0.48;
    const a = toScreen(o.x + 0.12, o.y + y, 0, s);
    ctx.beginPath();
    ctx.roundRect(a.x, a.y, 0.76 * s, 0.42 * s, s * 0.05);
    ctx.fillStyle = ["#fda4af", "#fde68a", "#a7f3d0", "#bfdbfe", "#ddd6fe", "#fbcfe8"][i];
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = Math.max(1.5, s * 0.05);
    ctx.stroke();
    ctx.fillStyle = "rgba(35,42,61,0.75)";
    ctx.font = `700 ${Math.round(s * 0.26)}px Fredoka, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(nums[i]), a.x + 0.38 * s, a.y + 0.22 * s);
  }
}

function drawMonkey(ctx: Ctx, o: P3, s: number) {
  const C = PIECES.monkey.color;
  groundShadow(ctx, o, 1.5, 0.55, 2.9, 0.5, s);
  const Z = 1.25;
  for (const x of [0.12, 2.88]) post(ctx, o, x, 0.3, Z, s, C);
  bar(ctx, o, { x: 0.12, y: 0.3, z: Z }, { x: 2.88, y: 0.3, z: Z }, s, "#facc15", 0.07);
  for (let i = 0; i <= 8; i++) {
    const x = 0.2 + i * 0.32;
    bar(ctx, o, { x, y: 0.3, z: Z }, { x, y: 0.8, z: Z }, s, "#cbd5e1", 0.05);
  }
  bar(ctx, o, { x: 0.12, y: 0.8, z: Z }, { x: 2.88, y: 0.8, z: Z }, s, "#facc15", 0.07);
  for (const x of [0.12, 2.88]) post(ctx, o, x, 0.8, Z, s, C);
  // Ladder rungs at the start.
  for (let i = 1; i <= 3; i++) bar(ctx, o, { x: 0.12, y: 0.3, z: (Z * i) / 4 }, { x: 0.12, y: 0.8, z: (Z * i) / 4 }, s, "#cbd5e1", 0.05);
}

function drawTire(ctx: Ctx, o: P3, s: number, park: Park | null, piece: Piece | null) {
  groundShadow(ctx, o, 1, 1.1, 1.9, 1.2, s);
  const Z = 1.75;
  for (const x of [0.12, 1.88]) bar(ctx, o, { x, y: 0.7, z: 0 }, { x, y: 1.1, z: Z }, s, PIECES.tire.color, 0.1);
  bar(ctx, o, { x: 0.12, y: 1.1, z: Z }, { x: 1.88, y: 1.1, z: Z }, s, "#64748b", 0.1);
  const uid = piece?.users[0];
  const kid = park && uid != null ? kidById(park, uid) : null;
  const riding = kid && kid.state === "play";
  const pos = riding ? toScreen(kid.x, kid.y, kid.z - 0.05, s) : toScreen(o.x + 1, o.y + 1.1, 0.45, s);
  const top = toScreen(o.x + 1, o.y + 1.1, Z, s);
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = Math.max(1, s * 0.035);
  for (const dx of [-0.2, 0, 0.2]) {
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(pos.x + dx * s, pos.y - s * 0.05);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y, s * 0.34, s * 0.16, 0, 0, TAU);
  ctx.ellipse(pos.x, pos.y, s * 0.17, s * 0.07, 0, 0, TAU, true);
  ctx.fillStyle = "#1f2937";
  ctx.fill("evenodd");
  ink(ctx, s, 0.5);
  for (const x of [0.12, 1.88]) bar(ctx, o, { x, y: 1.5, z: 0 }, { x, y: 1.1, z: Z }, s, PIECES.tire.color, 0.1);
}

function drawWall(ctx: Ctx, o: P3, s: number) {
  const C = PIECES.wall.color;
  groundShadow(ctx, o, 1, 0.7, 2, 0.5, s);
  const H = 1.7;
  const tl = toScreen(o.x + 0.08, o.y + 0.75, H, s);
  ctx.beginPath();
  ctx.roundRect(tl.x, tl.y, 1.84 * s, H * s, s * 0.06);
  ctx.fillStyle = C;
  ctx.fill();
  ink(ctx, s, 0.8);
  // Top deck.
  const deck = toScreen(o.x + 0.08, o.y + 0.25, H, s);
  ctx.beginPath();
  ctx.rect(deck.x, deck.y, 1.84 * s, 0.5 * s);
  ctx.fillStyle = shadeHex(C, 0.3);
  ctx.fill();
  ink(ctx, s, 0.6);
  const rng = mulberry32(5);
  const holds = ["#facc15", "#22c55e", "#f97316", "#38bdf8", "#ec4899"];
  for (let i = 0; i < 14; i++) {
    const x = tl.x + (0.15 + rng() * 1.55) * s;
    const y = tl.y + (0.12 + rng() * (H - 0.25)) * s;
    ctx.beginPath();
    ctx.ellipse(x, y, s * 0.07, s * 0.055, rng() * 3, 0, TAU);
    ctx.fillStyle = holds[i % holds.length];
    ctx.fill();
    ink(ctx, s, 0.35);
  }
}

function drawTrampoline(ctx: Ctx, o: P3, s: number) {
  const c = toScreen(o.x + 1, o.y + 1, 0, s);
  shadow(ctx, c.x, c.y + s * 0.1, s * 0.95, s * 0.7, 0.2);
  const top = toScreen(o.x + 1, o.y + 1, 0.22, s);
  for (const [dx, dy] of [[-0.7, 0.45], [0.7, 0.45], [-0.7, -0.35], [0.7, -0.35]]) {
    ctx.beginPath();
    ctx.moveTo(top.x + dx * s, top.y + dy * s);
    ctx.lineTo(top.x + dx * s, top.y + dy * s + s * 0.24);
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.07;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(top.x, top.y, s * 0.95, s * 0.72, 0, 0, TAU);
  ctx.fillStyle = PIECES.trampoline.color;
  ctx.fill();
  ink(ctx, s, 0.8);
  ctx.beginPath();
  ctx.ellipse(top.x, top.y, s * 0.74, s * 0.54, 0, 0, TAU);
  ctx.fillStyle = "#1e293b";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = Math.max(1, s * 0.02);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    ctx.beginPath();
    ctx.moveTo(top.x + Math.cos(a) * s * 0.75, top.y + Math.sin(a) * s * 0.55);
    ctx.lineTo(top.x + Math.cos(a) * s * 0.9, top.y + Math.sin(a) * s * 0.68);
    ctx.stroke();
  }
}

function drawPlayhouse(ctx: Ctx, o: P3, s: number) {
  groundShadow(ctx, o, 1, 1.1, 2, 1.7, s);
  const C = PIECES.playhouse.color;
  const H = 1.05;
  // Side wall (depth) then front wall.
  const back = toScreen(o.x + 0.1, o.y + 0.35, H, s);
  const front = toScreen(o.x + 0.1, o.y + 1.85, H, s);
  ctx.beginPath();
  ctx.rect(back.x, back.y, 1.8 * s, front.y - back.y);
  ctx.fillStyle = shadeHex(C, 0.25);
  ctx.fill();
  ink(ctx, s, 0.6);
  ctx.beginPath();
  ctx.rect(front.x, front.y, 1.8 * s, H * s);
  ctx.fillStyle = C;
  ctx.fill();
  ink(ctx, s, 0.8);
  // Roof.
  ctx.beginPath();
  ctx.moveTo(front.x - s * 0.15, front.y + s * 0.02);
  ctx.lineTo(front.x + 0.9 * s, back.y - s * 0.7);
  ctx.lineTo(front.x + 1.95 * s, front.y + s * 0.02);
  ctx.closePath();
  ctx.fillStyle = "#dc2626";
  ctx.fill();
  ink(ctx, s, 0.8);
  // Door and windows.
  ctx.beginPath();
  ctx.roundRect(front.x + 0.68 * s, front.y + 0.4 * s, 0.44 * s, 0.65 * s, [s * 0.2, s * 0.2, 0, 0]);
  ctx.fillStyle = "#7c2d12";
  ctx.fill();
  ink(ctx, s, 0.5);
  for (const x of [0.2, 1.3]) {
    ctx.beginPath();
    ctx.roundRect(front.x + x * s, front.y + 0.22 * s, 0.32 * s, 0.32 * s, s * 0.04);
    ctx.fillStyle = "#bae6fd";
    ctx.fill();
    ink(ctx, s, 0.5);
  }
}

function drawPicnic(ctx: Ctx, o: P3, s: number) {
  groundShadow(ctx, o, 1, 1.1, 1.9, 1.6, s);
  const W = shadeHex(PIECES.picnic.color, 0.05);
  for (const y of [0.45, 1.75]) {
    const a = toScreen(o.x + 0.1, o.y + y - 0.12, 0.3, s);
    ctx.beginPath();
    ctx.roundRect(a.x, a.y, 1.8 * s, 0.26 * s, s * 0.05);
    ctx.fillStyle = W;
    ctx.fill();
    ink(ctx, s, 0.6);
  }
  for (const x of [0.35, 1.65]) post(ctx, o, x, 1.1, 0.55, s, "#78350f", 0.08);
  const t = toScreen(o.x + 0.15, o.y + 0.65, 0.58, s);
  ctx.beginPath();
  ctx.roundRect(t.x, t.y, 1.7 * s, 0.85 * s, s * 0.06);
  ctx.fillStyle = "#ef4444";
  ctx.fill();
  ink(ctx, s, 0.7);
  // Gingham.
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 5; i++) ctx.fillRect(t.x + (0.1 + i * 0.34) * s, t.y + 0.04 * s, 0.14 * s, 0.77 * s);
  circle(ctx, t.x + 0.55 * s, t.y + 0.4 * s, s * 0.12, "#fde68a");
  circle(ctx, t.x + 1.15 * s, t.y + 0.45 * s, s * 0.09, "#22c55e");
}

function drawIcecream(ctx: Ctx, o: P3, s: number) {
  groundShadow(ctx, o, 0.5, 0.65, 0.9, 0.4, s);
  const base = toScreen(o.x + 0.5, o.y + 0.7, 0.15, s);
  ctx.beginPath();
  ctx.roundRect(base.x - s * 0.4, base.y - s * 0.55, s * 0.8, s * 0.55, s * 0.08);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ink(ctx, s, 0.7);
  ctx.fillStyle = PIECES.icecream.color;
  ctx.fillRect(base.x - s * 0.4, base.y - s * 0.3, s * 0.8, s * 0.1);
  for (const dx of [-0.25, 0.25]) {
    circle(ctx, base.x + dx * s, base.y + s * 0.02, s * 0.1, INK);
    circle(ctx, base.x + dx * s, base.y + s * 0.02, s * 0.05, "#94a3b8");
  }
  // Umbrella.
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, s * 0.035);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y - s * 0.55);
  ctx.lineTo(base.x, base.y - s * 1.2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(base.x, base.y - s * 1.35);
    ctx.lineTo(base.x - s * 0.55 + i * s * 0.275, base.y - s * 1.05);
    ctx.lineTo(base.x - s * 0.55 + (i + 1) * s * 0.275, base.y - s * 1.05);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? "#ffffff" : PIECES.icecream.color;
    ctx.fill();
    ink(ctx, s, 0.4);
  }
  // Cone sign.
  const c = { x: base.x, y: base.y - s * 0.42 };
  ctx.beginPath();
  ctx.moveTo(c.x - s * 0.08, c.y - s * 0.03);
  ctx.lineTo(c.x, c.y + s * 0.15);
  ctx.lineTo(c.x + s * 0.08, c.y - s * 0.03);
  ctx.fillStyle = "#d97706";
  ctx.fill();
  circle(ctx, c.x, c.y - s * 0.06, s * 0.08, "#fbcfe8");
}

function drawBush(ctx: Ctx, o: P3, s: number) {
  groundShadow(ctx, o, 0.5, 0.6, 0.9, 0.4, s);
  const b = toScreen(o.x + 0.5, o.y + 0.6, 0, s);
  for (const [dx, dy, r] of [[-0.22, -0.25, 0.27], [0.22, -0.25, 0.27], [0, -0.45, 0.3]]) {
    ctx.beginPath();
    ctx.arc(b.x + dx * s, b.y + dy * s, r * s, 0, TAU);
    ctx.fillStyle = PIECES.bush.color;
    ctx.fill();
    ink(ctx, s, 0.6);
  }
  circle(ctx, b.x - s * 0.08, b.y - s * 0.55, s * 0.09, "#22c55e");
  circle(ctx, b.x + s * 0.2, b.y - s * 0.3, s * 0.05, "#ef4444");
  circle(ctx, b.x - s * 0.25, b.y - s * 0.22, s * 0.05, "#ef4444");
}

function drawLamp(ctx: Ctx, o: P3, s: number, t: number) {
  groundShadow(ctx, o, 0.5, 0.6, 0.5, 0.25, s);
  post(ctx, o, 0.5, 0.6, 1.9, s, PIECES.lamp.color, 0.08);
  const head = toScreen(o.x + 0.5, o.y + 0.6, 2.0, s);
  const glow = 0.25 + Math.sin(t / 700) * 0.05;
  ctx.fillStyle = `rgba(253,224,71,${glow})`;
  ctx.beginPath();
  ctx.arc(head.x, head.y, s * 0.45, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(head.x - s * 0.15, head.y - s * 0.2, s * 0.3, s * 0.3, s * 0.06);
  ctx.fillStyle = "#fef08a";
  ctx.fill();
  ink(ctx, s, 0.6);
  ctx.beginPath();
  ctx.moveTo(head.x - s * 0.22, head.y - s * 0.2);
  ctx.lineTo(head.x, head.y - s * 0.36);
  ctx.lineTo(head.x + s * 0.22, head.y - s * 0.2);
  ctx.closePath();
  ctx.fillStyle = PIECES.lamp.color;
  ctx.fill();
  ink(ctx, s, 0.6);
}

function drawPond(ctx: Ctx, o: P3, s: number, t: number) {
  const c = toScreen(o.x + 1, o.y + 1, 0, s);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, s * 0.95, s * 0.8, 0, 0, TAU);
  ctx.fillStyle = "#a8a29e";
  ctx.fill();
  ink(ctx, s, 0.6);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, s * 0.82, s * 0.67, 0, 0, TAU);
  ctx.fillStyle = PIECES.pond.color;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = Math.max(1, s * 0.03);
  for (const r of [0.25, 0.45]) {
    ctx.beginPath();
    ctx.ellipse(c.x - s * 0.2, c.y + s * 0.1, s * r, s * r * 0.4, 0, 0.2, 2.2);
    ctx.stroke();
  }
  // A lily pad and a little duck paddling around.
  ctx.beginPath();
  ctx.arc(c.x + s * 0.4, c.y + s * 0.28, s * 0.14, 0.4, TAU - 0.2);
  ctx.lineTo(c.x + s * 0.4, c.y + s * 0.28);
  ctx.fillStyle = "#4ade80";
  ctx.fill();
  const a = t / 2600 + o.x;
  const d = { x: c.x + Math.cos(a) * s * 0.45, y: c.y + Math.sin(a) * s * 0.32 };
  const face = Math.cos(a + Math.PI / 2) > 0 ? 1 : -1;
  ctx.beginPath();
  ctx.ellipse(d.x, d.y, s * 0.16, s * 0.1, 0, 0, TAU);
  ctx.fillStyle = "#fde047";
  ctx.fill();
  ink(ctx, s, 0.45);
  ctx.beginPath();
  ctx.arc(d.x + face * s * 0.1, d.y - s * 0.12, s * 0.08, 0, TAU);
  ctx.fill();
  ink(ctx, s, 0.45);
  ctx.beginPath();
  ctx.ellipse(d.x + face * s * 0.19, d.y - s * 0.11, s * 0.05, s * 0.025, 0, 0, TAU);
  ctx.fillStyle = "#fb923c";
  ctx.fill();
  circle(ctx, d.x + face * s * 0.12, d.y - s * 0.14, s * 0.015 + 0.5, INK);
  // Reeds.
  ctx.strokeStyle = "#15803d";
  ctx.lineWidth = Math.max(1.5, s * 0.04);
  for (const dx of [-0.75, -0.65, -0.55]) {
    ctx.beginPath();
    ctx.moveTo(c.x + dx * s, c.y - s * 0.3);
    ctx.lineTo(c.x + dx * s - s * 0.04, c.y - s * 0.75);
    ctx.stroke();
  }
}

// ─── Joined-up flowers, hedges and ponds ─────────────────────────────────────

type Links = { n: boolean; e: boolean; s: boolean; w: boolean };
const linksAt = (tiles: Set<string>, x: number, y: number): Links => ({
  n: tiles.has(`${x},${y - 1}`),
  e: tiles.has(`${x + 1},${y}`),
  s: tiles.has(`${x},${y + 1}`),
  w: tiles.has(`${x - 1},${y}`),
});

/**
 * Add the outline of a set of tiles to the path as one blob: each tile is a
 * rounded rectangle pulled in by `inset` on its open sides and running flush
 * into its neighbors, with round corners only on the outside.
 */
function tileUnion(ctx: Ctx, tiles: Set<string>, s: number, inset: number, r: number) {
  ctx.beginPath();
  for (const key of tiles) {
    const [x, y] = key.split(",").map(Number);
    const l = linksAt(tiles, x, y);
    const x0 = x + (l.w ? 0 : inset);
    const x1 = x + 1 - (l.e ? 0 : inset);
    const y0 = y + (l.n ? 0 : inset);
    const y1 = y + 1 - (l.s ? 0 : inset);
    const k = (a: boolean, b: boolean) => (a || b ? 0 : r * s);
    // Overlap a hair into neighbors so there are no seams between tiles.
    const ox = (l.e ? 0.5 : 0) + (l.w ? 0.5 : 0);
    const oy = (l.s ? 0.5 : 0) + (l.n ? 0.5 : 0);
    ctx.roundRect(
      x0 * s - (l.w ? 0.5 : 0),
      (y0 + TOP) * s - (l.n ? 0.5 : 0),
      (x1 - x0) * s + ox,
      (y1 - y0) * s + oy,
      [k(l.n, l.w), k(l.n, l.e), k(l.s, l.e), k(l.s, l.w)],
    );
  }
}

/** The flat parts of joined groups (garden beds, pond water), drawn on the ground. */
function drawMergedGround(ctx: Ctx, park: Park, s: number, t: number) {
  const lw = Math.max(1.25, s * 0.042 * 0.6) / s;
  for (const g of decorGroups(park).groups) {
    if (g.type === "flowers") {
      tileUnion(ctx, g.tiles, s, 0.04 - lw, 0.3);
      ctx.fillStyle = INK;
      ctx.fill();
      tileUnion(ctx, g.tiles, s, 0.04, 0.28);
      ctx.fillStyle = "#e7d3b0";
      ctx.fill();
      tileUnion(ctx, g.tiles, s, 0.13, 0.22);
      ctx.fillStyle = "#4ade80";
      ctx.fill();
    } else if (g.type === "pond") {
      tileUnion(ctx, g.tiles, s, 0.06 - lw, 0.5);
      ctx.fillStyle = INK;
      ctx.fill();
      tileUnion(ctx, g.tiles, s, 0.06, 0.48);
      ctx.fillStyle = "#a8a29e";
      ctx.fill();
      tileUnion(ctx, g.tiles, s, 0.18, 0.4);
      ctx.fillStyle = PIECES.pond.color;
      ctx.fill();
      // Gentle ripples drifting across the water.
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = Math.max(1, s * 0.03);
      for (const key of g.tiles) {
        const [x, y] = key.split(",").map(Number);
        if ((x * 7 + y * 3) % 3) continue;
        const c = toScreen(x + 0.5, y + 0.5, 0, s);
        const d = Math.sin(t / 1400 + x + y) * s * 0.05;
        ctx.beginPath();
        ctx.ellipse(c.x + d, c.y, s * 0.28, s * 0.1, 0, 0.2, 2.6);
        ctx.stroke();
      }
    }
  }
}

function blossom(ctx: Ctx, x: number, y: number, r: number, c: string) {
  for (let p = 0; p < 5; p++) {
    const a = (p * TAU) / 5;
    circle(ctx, x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, r, c);
  }
  circle(ctx, x, y, r * 0.7, "#facc15");
}

/** One tile of a flower garden: lots of blooms, and some taller ones in bigger gardens. */
function drawGardenTile(ctx: Ctx, o: P3, s: number, g: DecorGroup) {
  const rng = mulberry32(o.x * 13 + o.y * 7);
  const cols = ["#ec4899", "#f97316", "#facc15", "#a855f7", "#ffffff", "#ef4444"];
  for (let i = 0; i < 8; i++) {
    const p = toScreen(o.x + 0.18 + rng() * 0.64, o.y + 0.2 + rng() * 0.62, 0, s);
    blossom(ctx, p.x, p.y, s * 0.05, cols[Math.floor(rng() * cols.length)]);
  }
  // Tall tulips, and a sunflower in gardens of four or more.
  const tall = g.uids.length >= 4 && rng() < 0.5 ? "sun" : rng() < 0.7 ? "tulip" : null;
  if (!tall) return;
  const b = toScreen(o.x + 0.3 + rng() * 0.4, o.y + 0.65, 0, s);
  const h = tall === "sun" ? 0.75 : 0.45;
  ctx.strokeStyle = "#15803d";
  ctx.lineWidth = Math.max(1.5, s * 0.04);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x, b.y - h * s);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(b.x + s * 0.07, b.y - h * s * 0.4, s * 0.08, s * 0.035, -0.5, 0, TAU);
  ctx.fillStyle = "#22c55e";
  ctx.fill();
  if (tall === "sun") {
    for (let p = 0; p < 10; p++) {
      const a = (p * TAU) / 10;
      ctx.beginPath();
      ctx.ellipse(b.x + Math.cos(a) * s * 0.11, b.y - h * s + Math.sin(a) * s * 0.11, s * 0.07, s * 0.035, a, 0, TAU);
      ctx.fillStyle = "#facc15";
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(b.x, b.y - h * s, s * 0.08, 0, TAU);
    ctx.fillStyle = "#92400e";
    ctx.fill();
    ink(ctx, s, 0.4);
  } else {
    const c = cols[Math.floor(rng() * 4)];
    ctx.beginPath();
    ctx.moveTo(b.x - s * 0.08, b.y - h * s - s * 0.1);
    ctx.lineTo(b.x - s * 0.04, b.y - h * s - s * 0.02);
    ctx.lineTo(b.x, b.y - h * s - s * 0.12);
    ctx.lineTo(b.x + s * 0.04, b.y - h * s - s * 0.02);
    ctx.lineTo(b.x + s * 0.08, b.y - h * s - s * 0.1);
    ctx.quadraticCurveTo(b.x + s * 0.09, b.y - h * s + s * 0.06, b.x, b.y - h * s + s * 0.05);
    ctx.quadraticCurveTo(b.x - s * 0.09, b.y - h * s + s * 0.06, b.x - s * 0.08, b.y - h * s - s * 0.1);
    ctx.fillStyle = c;
    ctx.fill();
    ink(ctx, s, 0.4);
  }
}

/**
 * A hedge: bushes that touch grow into one leafy blob. Each row of touching
 * bushes is drawn once, by its left-most bush, with one outline around the
 * whole row so it reads as a single hedge. Rows reach back into the row
 * behind them, so a block of bushes becomes one big hedge.
 */
function drawHedgeTile(ctx: Ctx, o: P3, s: number, g: DecorGroup) {
  if (g.tiles.has(`${o.x - 1},${o.y}`)) return; // drawn with the row's first bush
  let end = o.x;
  while (g.tiles.has(`${end + 1},${o.y}`)) end++;
  const n = end - o.x + 1;
  groundShadow(ctx, o, n / 2, 0.62, n - 0.05, 0.42, s);
  const b = toScreen(o.x, o.y + 0.62, 0, s);
  const puffs: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (g.tiles.has(`${o.x + i},${o.y - 1}`)) puffs.push([i + 0.3, -0.85, 0.3], [i + 0.7, -0.85, 0.3]);
    puffs.push([i + 0.27, -0.27, 0.29], [i + 0.73, -0.27, 0.29], [i + 0.5, -0.5, 0.33]);
    if (i < n - 1) puffs.push([i + 1, -0.3, 0.29], [i + 1, -0.56, 0.3]);
  }
  const lw = Math.max(1.25, s * 0.042 * 0.6);
  ctx.beginPath();
  for (const [dx, dy, r] of puffs) {
    ctx.moveTo(b.x + dx * s + r * s + lw, b.y + dy * s);
    ctx.arc(b.x + dx * s, b.y + dy * s, r * s + lw, 0, TAU);
  }
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.beginPath();
  for (const [dx, dy, r] of puffs) {
    ctx.moveTo(b.x + dx * s + r * s, b.y + dy * s);
    ctx.arc(b.x + dx * s, b.y + dy * s, r * s, 0, TAU);
  }
  ctx.fillStyle = PIECES.bush.color;
  ctx.fill();
  // Soft leafy highlights, berries and the odd flower.
  const rng = mulberry32(o.x * 31 + o.y * 17);
  for (let i = 0; i < n; i++) {
    circle(ctx, b.x + (i + 0.35 + rng() * 0.3) * s, b.y - (0.55 + rng() * 0.1) * s, s * 0.09, "#22c55e");
    circle(ctx, b.x + (i + 0.15 + rng() * 0.3) * s, b.y - (0.3 + rng() * 0.1) * s, s * 0.06, "#22c55e");
    if (rng() < 0.6) circle(ctx, b.x + (i + 0.2 + rng() * 0.6) * s, b.y - (0.12 + rng() * 0.2) * s, s * 0.05, "#ef4444");
    if (rng() < 0.35) blossom(ctx, b.x + (i + 0.2 + rng() * 0.6) * s, b.y - (0.25 + rng() * 0.3) * s, s * 0.035, "#f9a8d4");
  }
}

/** A pond that's part of a big pond: just its duck (with a duckling), lily pad and reeds. */
function drawBigPondLife(ctx: Ctx, o: P3, s: number, t: number, g: DecorGroup) {
  const c = toScreen(o.x + 1, o.y + 1, 0, s);
  ctx.beginPath();
  ctx.arc(c.x + s * 0.4, c.y + s * 0.28, s * 0.14, 0.4, TAU - 0.2);
  ctx.lineTo(c.x + s * 0.4, c.y + s * 0.28);
  ctx.fillStyle = "#4ade80";
  ctx.fill();
  const a = t / 2600 + o.x;
  const duck = (ang: number, k: number) => {
    const d = { x: c.x + Math.cos(ang) * s * 0.5, y: c.y + Math.sin(ang) * s * 0.36 };
    const face = Math.cos(ang + Math.PI / 2) > 0 ? 1 : -1;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, s * 0.16 * k, s * 0.1 * k, 0, 0, TAU);
    ctx.fillStyle = "#fde047";
    ctx.fill();
    ink(ctx, s, 0.45);
    ctx.beginPath();
    ctx.arc(d.x + face * s * 0.1 * k, d.y - s * 0.12 * k, s * 0.08 * k, 0, TAU);
    ctx.fill();
    ink(ctx, s, 0.45);
    ctx.beginPath();
    ctx.ellipse(d.x + face * s * 0.19 * k, d.y - s * 0.11 * k, s * 0.05 * k, s * 0.025 * k, 0, 0, TAU);
    ctx.fillStyle = "#fb923c";
    ctx.fill();
    circle(ctx, d.x + face * s * 0.12 * k, d.y - s * 0.14 * k, s * 0.015 + 0.5, INK);
  };
  duck(a, 1);
  duck(a - 0.55, 0.6);
  // Reeds only along the outside edge of the big pond.
  if (!g.tiles.has(`${o.x - 1},${o.y}`)) {
    ctx.strokeStyle = "#15803d";
    ctx.lineWidth = Math.max(1.5, s * 0.04);
    for (const dx of [-0.75, -0.65, -0.55]) {
      ctx.beginPath();
      ctx.moveTo(c.x + dx * s, c.y - s * 0.3);
      ctx.lineTo(c.x + dx * s - s * 0.04, c.y - s * 0.75);
      ctx.stroke();
    }
  }
}

export function drawPiece(
  ctx: Ctx,
  type: PieceId,
  x: number,
  y: number,
  s: number,
  park: Park | null,
  piece: Piece | null,
  t = 0,
  levelOverride?: number,
) {
  const level = levelOverride ?? piece?.level ?? 0;
  drawPieceArt(ctx, type, x, y, s, park, piece, t, level);
  if (level > 0) drawLevelTrim(ctx, type, x, y, s, t, level);
}

/** Upgrade dressing: a star plaque, bunting at level 2, golden twinkles at level 3. */
function drawLevelTrim(ctx: Ctx, type: PieceId, x: number, y: number, s: number, t: number, level: number) {
  const d = PIECES[type];
  const top = ICON_HEIGHT[type] * 0.85 + (type === "slide" && level === 2 ? 0.5 : 0);
  if (level >= 2 && type !== "slide") {
    const a = toScreen(x + 0.08, y + 0.2, top, s);
    const b = toScreen(x + d.w - 0.08, y + 0.2, top, s);
    const sag = s * 0.22;
    const midY = (a.y + b.y) / 2 + sag;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, s * 0.025);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo((a.x + b.x) / 2, midY + sag, b.x, b.y);
    ctx.stroke();
    const flags = Math.max(3, Math.round(d.w * 3));
    const cols = ["#ef4444", "#facc15", "#22c55e", "#3b82f6", "#a855f7"];
    for (let i = 1; i < flags; i++) {
      const u = i / flags;
      const fx = a.x + (b.x - a.x) * u;
      const fy = (1 - u) * (1 - u) * a.y + 2 * u * (1 - u) * (midY + sag) + u * u * b.y;
      ctx.beginPath();
      ctx.moveTo(fx - s * 0.09, fy);
      ctx.lineTo(fx + s * 0.09, fy);
      ctx.lineTo(fx, fy + s * 0.2);
      ctx.closePath();
      ctx.fillStyle = cols[i % cols.length];
      ctx.fill();
      ink(ctx, s, 0.35);
    }
  }
  if (level >= 3) {
    for (let i = 0; i < 3; i++) {
      const ph = t / 500 + i * 2.1;
      const tw = (Math.sin(ph) + 1) / 2;
      if (tw < 0.25) continue;
      const p = toScreen(x + d.w * (0.15 + 0.35 * i), y + 0.3 + (i % 2) * 0.4, top * (0.5 + 0.3 * (i % 2)) + 0.2, s);
      starPath(ctx, p.x, p.y, s * 0.12 * tw, ph * 0.2);
      ctx.fillStyle = "#fde047";
      ctx.fill();
      ink(ctx, s, 0.35);
    }
  }
  // Star plaque at the front corner.
  const pl = toScreen(x + d.w - 0.12, y + d.h - 0.05, 0, s);
  const w = s * (0.2 + 0.2 * level);
  const h = s * 0.26;
  ctx.beginPath();
  ctx.roundRect(pl.x - w, pl.y - h, w, h, h / 2);
  ctx.fillStyle = level >= 3 ? "#f59e0b" : "#7c3aed";
  ctx.fill();
  ink(ctx, s, 0.45);
  for (let i = 0; i < level; i++) {
    starPath(ctx, pl.x - w + s * 0.2 + i * s * 0.2, pl.y - h / 2, s * 0.08);
    ctx.fillStyle = level >= 3 ? "#ffffff" : "#fde047";
    ctx.fill();
  }
}

function drawPieceArt(
  ctx: Ctx,
  type: PieceId,
  x: number,
  y: number,
  s: number,
  park: Park | null,
  piece: Piece | null,
  t: number,
  level: number,
) {
  const o = { x, y, z: 0 };
  const group = park && piece ? decorGroups(park).byUid.get(piece.uid) : undefined;
  if (group) {
    if (type === "flowers") return drawGardenTile(ctx, o, s, group);
    if (type === "bush") return drawHedgeTile(ctx, o, s, group);
    if (type === "pond") return drawBigPondLife(ctx, o, s, t, group);
  }
  switch (type) {
    case "slide":
      return drawSlide(ctx, o, s, level);
    case "swings":
      return drawSwings(ctx, o, s, park, piece);
    case "jungle":
      return drawJungle(ctx, o, s);
    case "sandbox":
      return drawSandbox(ctx, o, s);
    case "seesaw":
      return drawSeesaw(ctx, o, s, park, piece);
    case "bench":
      return drawBench(ctx, o, s);
    case "spring":
      return drawSpring(ctx, o, s, park, piece);
    case "merry":
      return drawMerry(ctx, o, s, piece);
    case "fountain":
      return drawFountain(ctx, o, s, t);
    case "tree":
      return drawTree(ctx, o, s, t);
    case "flowers":
      return drawFlowers(ctx, o, s);
    case "hopscotch":
      return drawHopscotch(ctx, o, s);
    case "monkey":
      return drawMonkey(ctx, o, s);
    case "tire":
      return drawTire(ctx, o, s, park, piece);
    case "wall":
      return drawWall(ctx, o, s);
    case "trampoline":
      return drawTrampoline(ctx, o, s);
    case "playhouse":
      return drawPlayhouse(ctx, o, s);
    case "picnic":
      return drawPicnic(ctx, o, s);
    case "icecream":
      return drawIcecream(ctx, o, s);
    case "bush":
      return drawBush(ctx, o, s);
    case "lamp":
      return drawLamp(ctx, o, s, t);
    case "pond":
      return drawPond(ctx, o, s, t);
  }
}

/** How tall each piece is drawn (tiles above its footprint), for icon framing. */
const ICON_HEIGHT: Record<PieceId, number> = {
  slide: 2.1, swings: 1.8, jungle: 2.6, sandbox: 0.4, seesaw: 0.8, bench: 0.9,
  spring: 0.9, merry: 1.0, fountain: 1.0, tree: 2.1, flowers: 0.5,
  hopscotch: 0.1, monkey: 1.4, tire: 1.9, wall: 1.9, trampoline: 0.5, playhouse: 2.0,
  picnic: 0.7, icecream: 1.5, bush: 0.8, lamp: 2.4, pond: 0.3,
};

/** Draw a piece centred in a size x size box, for the tray. */
export function drawPieceIcon(ctx: Ctx, type: PieceId, size: number, level = 0) {
  const d = PIECES[type];
  const tall = ICON_HEIGHT[type] + (type === "slide" && level === 2 ? 0.5 : 0) + (level >= 2 && type !== "slide" ? 0.3 : 0);
  const s = Math.min(size / (d.w + 0.3), size / (d.h + tall + 0.2));
  ctx.save();
  const w = d.w * s;
  const h = (d.h + tall) * s;
  // Shift so the piece's footprint + height is centred.
  ctx.translate((size - w) / 2, (size - h) / 2 + tall * s - TOP * s);
  drawPiece(ctx, type, 0, 0, s, null, null, 0, level);
  ctx.restore();
}

// ─── Kids ─────────────────────────────────────────────────────────────────────

function limb(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, color: string) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineCap = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = w + Math.max(1.5, w * 0.45);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

function drawHairBack(ctx: Ctx, look: KidLook, hx: number, hy: number, r: number) {
  ctx.fillStyle = look.hair;
  if (look.hairStyle === "long") {
    ctx.beginPath();
    ctx.roundRect(hx - r * 1.08, hy - r * 0.4, r * 2.16, r * 1.75, r * 0.5);
    ctx.fill();
    ink(ctx, r * 5, 0.5);
  }
  if (look.hairStyle === "pigtails") {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(hx + side * r * 1.15, hy + r * 0.2, r * 0.42, 0, TAU);
      ctx.fill();
      ink(ctx, r * 5, 0.5);
    }
  }
  if (look.hairStyle === "bun") {
    ctx.beginPath();
    ctx.arc(hx, hy - r * 1.05, r * 0.42, 0, TAU);
    ctx.fill();
    ink(ctx, r * 5, 0.5);
  }
}

function drawHairFront(ctx: Ctx, look: KidLook, hx: number, hy: number, r: number) {
  ctx.fillStyle = look.hair;
  switch (look.hairStyle) {
    case "curly":
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + (i / 6) * Math.PI;
        ctx.beginPath();
        ctx.arc(hx + Math.cos(a) * r * 0.9, hy + Math.sin(a) * r * 0.8, r * 0.36, 0, TAU);
        ctx.fill();
      }
      break;
    case "spiky":
      ctx.beginPath();
      ctx.moveTo(hx - r, hy - r * 0.1);
      for (let i = 0; i <= 5; i++) {
        const x = hx - r + (i / 5) * r * 2;
        ctx.lineTo(x - r * 0.2, hy - r * 0.9);
        ctx.lineTo(x, hy - r * 1.35 + (i % 2) * r * 0.15);
        ctx.lineTo(x + r * 0.2, hy - r * 0.9);
      }
      ctx.lineTo(hx + r, hy - r * 0.1);
      ctx.closePath();
      ctx.fill();
      ink(ctx, r * 5, 0.45);
      break;
    default: {
      // A cap of hair with a side-swept fringe.
      ctx.beginPath();
      ctx.arc(hx, hy, r * 1.02, Math.PI * 1.02, Math.PI * 1.98);
      ctx.quadraticCurveTo(hx + r * 0.3, hy - r * 0.35, hx - r * 0.2, hy - r * 0.45);
      ctx.quadraticCurveTo(hx - r * 0.7, hy - r * 0.3, hx - r * 1.02, hy - r * 0.05);
      ctx.closePath();
      ctx.fill();
      ink(ctx, r * 5, 0.45);
    }
  }
}

/** Draw one kid with their feet at (px, py). `u` is the tile size. */
export function drawKidFigure(ctx: Ctx, look: KidLook, px: number, py: number, u: number, pose: Pose, facing: 1 | -1, anim: number, t: number) {
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(facing, 1);
  const k = u * 1.2;
  const walk = pose === "walk" ? Math.sin(anim * 11) : 0;
  const bob = pose === "walk" ? Math.abs(Math.sin(anim * 11)) * k * 0.03 : 0;
  const seated = pose === "sit" || pose === "swing" || pose === "slide" || pose === "dig" || pose === "bounce";
  const hipY = (seated ? -0.12 : -0.22) * k - bob;
  const lw = k * 0.085;

  // Legs.
  if (seated) {
    const kneeX = pose === "dig" ? 0.06 : 0.14;
    limb(ctx, -0.04 * k, hipY, kneeX * k, hipY + 0.02 * k, lw, look.pants);
    limb(ctx, 0.04 * k, hipY, (kneeX + 0.06) * k, hipY + 0.03 * k, lw, look.pants);
    if (pose !== "dig") {
      limb(ctx, kneeX * k, hipY + 0.02 * k, (kneeX + (pose === "slide" ? 0.12 : 0.04)) * k, hipY + (pose === "slide" ? 0.02 : 0.12) * k, lw, look.pants);
    }
  } else {
    const climb = pose === "climb" ? Math.sin(t / 120) : 0;
    limb(ctx, -0.045 * k, hipY, (-0.045 + walk * 0.07) * k, -0.01 * k - Math.max(0, climb) * 0.06 * k, lw, look.pants);
    limb(ctx, 0.045 * k, hipY, (0.045 - walk * 0.07) * k, -0.01 * k - Math.max(0, -climb) * 0.06 * k, lw, look.pants);
  }

  // Body.
  const bodyTop = hipY - 0.27 * k;
  ctx.beginPath();
  ctx.roundRect(-0.13 * k, bodyTop, 0.26 * k, 0.3 * k, 0.09 * k);
  ctx.fillStyle = look.shirt;
  ctx.fill();
  ink(ctx, u, 0.55);

  // Arms.
  const sh = bodyTop + 0.06 * k;
  const aw = lw * 0.85;
  const up = pose === "climb" || pose === "hang" || pose === "slide" || pose === "swing" || pose === "jump";
  if (pose === "wave") {
    const w = Math.sin(t / 110) * 0.06;
    limb(ctx, -0.1 * k, sh, -0.13 * k, sh + 0.17 * k, aw, look.skin);
    limb(ctx, 0.1 * k, sh, (0.2 + w) * k, sh - 0.2 * k, aw, look.skin);
  } else if (up) {
    const c = pose === "climb" ? Math.sin(t / 120) * 0.05 : 0;
    limb(ctx, -0.1 * k, sh, -0.12 * k, sh - (0.2 + c) * k, aw, look.skin);
    limb(ctx, 0.1 * k, sh, 0.12 * k, sh - (0.2 - c) * k, aw, look.skin);
  } else if (pose === "dig") {
    const d = Math.sin(t / 140) * 0.06;
    limb(ctx, -0.1 * k, sh, -0.02 * k, sh + 0.18 * k, aw, look.skin);
    limb(ctx, 0.1 * k, sh, 0.22 * k, sh + (0.14 + d) * k, aw, look.skin);
  } else if (pose === "drink") {
    limb(ctx, 0.1 * k, sh, 0.2 * k, sh + 0.05 * k, aw, look.skin);
    limb(ctx, -0.1 * k, sh, -0.12 * k, sh + 0.17 * k, aw, look.skin);
  } else {
    const sw = walk * 0.06;
    limb(ctx, -0.1 * k, sh, (-0.13 - sw) * k, sh + 0.17 * k, aw, look.skin);
    limb(ctx, 0.1 * k, sh, (0.13 + sw) * k, sh + 0.17 * k, aw, look.skin);
  }

  // Head.
  const r = 0.19 * k;
  const hx = pose === "drink" ? 0.05 * k : 0;
  const hy = bodyTop - r * 0.85 + (pose === "drink" ? 0.05 * k : 0);
  drawHairBack(ctx, look, hx, hy, r);
  ctx.beginPath();
  ctx.arc(hx, hy, r, 0, TAU);
  ctx.fillStyle = look.skin;
  ctx.fill();
  ink(ctx, u, 0.55);
  drawHairFront(ctx, look, hx, hy, r);
  // Face (looking a little toward where they're facing).
  const fx = hx + r * 0.18;
  const blink = (t / 1000 + px * 0.01) % 3.7 < 0.12;
  if (blink) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, r * 0.12);
    for (const dx of [-0.35, 0.35]) {
      ctx.beginPath();
      ctx.moveTo(fx + dx * r - r * 0.1, hy + r * 0.05);
      ctx.lineTo(fx + dx * r + r * 0.1, hy + r * 0.05);
      ctx.stroke();
    }
  } else {
    for (const dx of [-0.35, 0.35]) circle(ctx, fx + dx * r, hy + r * 0.05, r * 0.12, INK);
  }
  cheeks(ctx, fx, hy + r * 0.35, r * 0.55, r * 0.16);
  const excited = pose === "slide" || pose === "swing" || pose === "bounce" || pose === "wave";
  drawMouth(ctx, fx, hy + r * 0.45, r * 0.5, excited ? "open" : "smile");
  ctx.restore();
}

function drawBubble(ctx: Ctx, x: number, y: number, s: number, text: string, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const w = s * 0.62;
  const h = s * 0.52;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h, w, h, s * 0.18);
  ctx.moveTo(x - s * 0.08, y - 1);
  ctx.lineTo(x, y + s * 0.12);
  ctx.lineTo(x + s * 0.08, y - 1);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ink(ctx, s, 0.5);
  ctx.font = `${Math.round(s * 0.32)}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = INK;
  ctx.fillText(text, x, y - h / 2 + 1);
  ctx.restore();
}

function drawKid(ctx: Ctx, k: Kid, s: number, t: number, selected: boolean) {
  const g = toScreen(k.x, k.y, 0, s);
  const p = toScreen(k.x, k.y, k.z, s);
  const sc = Math.max(0.5, 1 - k.z * 0.2);
  shadow(ctx, g.x, g.y, s * 0.18 * sc, s * 0.07 * sc, 0.22);
  if (selected) {
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, s * 0.3, s * 0.13, 0, 0, TAU);
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.stroke();
  }
  if (k.special) {
    ctx.fillStyle = `rgba(250,204,21,${0.25 + 0.12 * Math.sin(t / 200)})`;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, s * 0.42, s * 0.18, 0, 0, TAU);
    ctx.fill();
  }
  if (k.balloon) {
    const hx = p.x + k.facing * s * 0.2;
    const hy = p.y - s * 0.5;
    const sway = Math.sin(t * 0.003 + k.seed) * s * 0.08;
    drawBalloon(ctx, hx, hy, hx + sway + k.facing * s * 0.1, p.y - s * 1.55, s * 0.22, k.balloon);
  }
  drawKidFigure(ctx, k.look, p.x, p.y, s, k.pose, k.facing, k.anim, t + k.seed * 100);
  if (k.special) {
    // A little gold crown.
    const cx = p.x;
    const cy = p.y - s * 1.06;
    const w = s * 0.3;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy);
    ctx.lineTo(cx - w / 2, cy - w * 0.55);
    ctx.lineTo(cx - w / 4, cy - w * 0.25);
    ctx.lineTo(cx, cy - w * 0.7);
    ctx.lineTo(cx + w / 4, cy - w * 0.25);
    ctx.lineTo(cx + w / 2, cy - w * 0.55);
    ctx.lineTo(cx + w / 2, cy);
    ctx.closePath();
    ctx.fillStyle = "#facc15";
    ctx.fill();
    ink(ctx, s, 0.5);
    circle(ctx, cx, cy - w * 0.2, w * 0.08, "#ef4444");
  }
}

function drawKidLabels(ctx: Ctx, k: Kid, s: number, selected: boolean) {
  const p = toScreen(k.x, k.y, k.z, s);
  const headTop = p.y - s * (k.special ? 1.25 : 0.95);
  if (k.bubble) {
    const a = Math.min(1, k.bubble.ms / 250);
    drawBubble(ctx, p.x, headTop - s * 0.12, s, k.bubble.text, a);
  } else if (selected) {
    ctx.font = `600 ${Math.round(s * 0.26)}px Fredoka, system-ui, sans-serif`;
    const w = ctx.measureText(k.name).width + s * 0.3;
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, headTop - s * 0.42, w, s * 0.36, s * 0.18);
    ctx.fillStyle = "#facc15";
    ctx.fill();
    ink(ctx, s, 0.5);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(k.name, p.x, headTop - s * 0.24 + 1);
  }
}

// ─── Whole scene ──────────────────────────────────────────────────────────────

export interface SceneOpts {
  s: number;
  /** Camera offset in CSS pixels (top-left of the view inside the world). */
  cam: { x: number; y: number };
  /** View size in CSS pixels. */
  view: { w: number; h: number };
  dpr: number;
  t: number;
  name: string;
  overlay: Overlay;
  selectedKid: number | null;
  /** Land tool is on: make plots for sale stand out. */
  showPlots: boolean;
}

/** The piece a kid is sitting on, so they draw on top of it. */
function ridingOn(park: Park, k: Kid): Piece | null {
  if (!k.target || !(k.state === "board" || k.state === "wait" || k.state === "play")) return null;
  return park.pieces.find((p) => p.uid === k.target!.uid) ?? null;
}

export function drawScene(ctx: Ctx, park: Park, o: SceneOpts) {
  const { s, dpr, t, cam } = o;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, -cam.x * dpr, -cam.y * dpr);

  // Visible tiles (with a margin for tall things that poke into view).
  const c: Cull = {
    x0: Math.floor(cam.x / s) - 1,
    x1: Math.ceil((cam.x + o.view.w) / s) + 1,
    y0: Math.floor(cam.y / s - TOP) - 1,
    y1: Math.ceil((cam.y + o.view.h) / s - TOP) + 3,
  };
  const visible = (x: number, y: number, w: number, h: number) =>
    x + w >= c.x0 && x <= c.x1 && y + h >= c.y0 && y - 3 <= c.y1;

  drawGround(ctx, park, s, c, o.showPlots);
  drawMergedGround(ctx, park, s, t);

  // Tool overlays on the ground.
  const ov = o.overlay;
  if (ov.kind === "place") {
    const d = PIECES[ov.type];
    const spots = [{ x: ov.x, y: ov.y, ok: canPlace(park, ov.type, ov.x, ov.y, ov.ignoreUid) && ov.afford !== false }, ...(ov.more ?? [])];
    for (const sp of spots) {
      ctx.fillStyle = sp.ok ? "rgba(34,197,94,0.35)" : "rgba(239,68,68,0.38)";
      ctx.strokeStyle = sp.ok ? "#16a34a" : "#dc2626";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sp.x * s + 1, (sp.y + TOP) * s + 1, d.w * s - 2, d.h * s - 2, s * 0.12);
      ctx.fill();
      ctx.setLineDash([s * 0.15, s * 0.1]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else if (ov.kind === "box") {
    const r = ov.rect;
    ctx.fillStyle = "rgba(239,68,68,0.18)";
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(r.x0 * s + 1, (r.y0 + TOP) * s + 1, (r.x1 - r.x0 + 1) * s - 2, (r.y1 - r.y0 + 1) * s - 2, s * 0.12);
    ctx.fill();
    ctx.setLineDash([s * 0.15, s * 0.1]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (ov.kind === "path") {
    ctx.fillStyle = ov.erase ? "rgba(239,68,68,0.3)" : "rgba(241,217,166,0.7)";
    ctx.strokeStyle = ov.erase ? "#dc2626" : PATH_EDGE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(ov.x * s + 1, (ov.y + TOP) * s + 1, s - 2, s - 2, s * 0.1);
    ctx.fill();
    ctx.stroke();
  }

  // Depth-sort everything that stands up by where it touches the ground.
  type Item = { key: number; draw: () => void };
  const items: Item[] = [];

  // Fences along the edge of the land the park owns.
  const gate = new Set(GATE_TILES.map(([x, y]) => `${x},${y}`));
  for (let y = Math.max(0, c.y0); y <= Math.min(ROWS - 1, c.y1); y++)
    for (let x = Math.max(0, c.x0); x <= Math.min(COLS - 1, c.x1); x++) {
      if (!owns(park, x, y)) {
        // Wild trees and bushes on land that isn't yours yet.
        const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const r = h - Math.floor(h);
        if (r < 0.045) items.push({ key: y + 0.6, draw: () => drawTree(ctx, { x, y, z: 0 }, s, t) });
        else if (r < 0.09) items.push({ key: y + 0.6, draw: () => drawBush(ctx, { x, y, z: 0 }, s) });
        continue;
      }
      if (!owns(park, x, y - 1)) items.push({ key: y - 0.02, draw: () => fenceH(ctx, x, y, s) });
      if (!owns(park, x, y + 1) && !gate.has(`${x},${y}`)) items.push({ key: y + 1.02, draw: () => fenceH(ctx, x, y + 1, s) });
      if (!owns(park, x - 1, y)) items.push({ key: y + 0.5, draw: () => fenceV(ctx, x, y, s) });
      if (!owns(park, x + 1, y)) items.push({ key: y + 0.5, draw: () => fenceV(ctx, x + 1, y, s) });
    }
  items.push({ key: ROWS + 0.05, draw: () => drawGate(ctx, s, o.name) });
  if (park.truck) items.push({ key: TRUCK_GROUND, draw: () => drawTruck(ctx, park, s, t) });

  const price = nextLandPrice(park);
  for (const p of buyablePlots(park)) {
    if (!visible(p.cx * CHUNK, p.cy * CHUNK, CHUNK, CHUNK)) continue;
    items.push({
      key: p.cy * CHUNK + CHUNK / 2,
      draw: () => drawSaleSign(ctx, p.cx, p.cy, s, price, park.smiles >= price, o.showPlots),
    });
  }

  const pieceKey = (p: Piece) => p.y + PIECES[p.type].h - 0.05;
  for (const p of park.pieces) {
    const d = PIECES[p.type];
    if (!visible(p.x, p.y, d.w, d.h)) continue;
    const moving = ov.kind === "place" && ov.ignoreUid === p.uid;
    const hot =
      ((ov.kind === "remove" || ov.kind === "pick") && ov.uid === p.uid) || (ov.kind === "box" && ov.uids.includes(p.uid));
    items.push({
      key: pieceKey(p),
      draw: () => {
        if (moving) ctx.globalAlpha = 0.25;
        drawPiece(ctx, p.type, p.x, p.y, s, park, p, t);
        if (hot) {
          ctx.fillStyle = ov.kind === "pick" ? "rgba(59,130,246,0.22)" : "rgba(239,68,68,0.28)";
          ctx.beginPath();
          ctx.roundRect(p.x * s, (p.y + TOP - ICON_HEIGHT[p.type]) * s, d.w * s, (d.h + ICON_HEIGHT[p.type]) * s, s * 0.2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      },
    });
  }
  for (const sp of park.sparkles) {
    if (!visible(sp.x, sp.y, 1, 1)) continue;
    items.push({ key: sp.y, draw: () => drawSparkle(ctx, sp.x, sp.y, s, t, sp.ms) });
  }
  for (const k of park.kids) {
    if (!visible(k.x - 1, k.y - 1, 2, 2)) continue;
    const on = ridingOn(park, k);
    const key = on ? Math.max(k.y, pieceKey(on) + 0.001) : k.y;
    items.push({ key, draw: () => drawKid(ctx, k, s, t, k.id === o.selectedKid) });
  }
  items.sort((a, b) => a.key - b.key);
  for (const it of items) it.draw();

  // Ghost of the piece being placed.
  if (ov.kind === "place") {
    ctx.globalAlpha = 0.7;
    for (const sp of [...(ov.more ?? [])].sort((a, b) => a.y - b.y)) drawPiece(ctx, ov.type, sp.x, sp.y, s, null, null, t);
    drawPiece(ctx, ov.type, ov.x, ov.y, s, null, null, t);
    ctx.globalAlpha = 1;
  }

  drawNight(ctx, park, s, c, t);

  drawTruckCall(ctx, park, s, t);

  // Bubbles, names and floating smiles on top of everything.
  for (const k of park.kids) if (visible(k.x - 1, k.y - 1, 2, 2)) drawKidLabels(ctx, k, s, k.id === o.selectedKid);
  for (const f of park.floaters) {
    const u = f.ms / 1400;
    const p = toScreen(f.x, f.y, f.z + u * 0.9, s);
    ctx.globalAlpha = u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25;
    ctx.font = `700 ${Math.round(s * 0.34)}px Fredoka, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.strokeStyle = INK;
    ctx.lineJoin = "round";
    ctx.strokeText(f.text, p.x - s * 0.15, p.y);
    ctx.fillStyle = "#facc15";
    ctx.fillText(f.text, p.x - s * 0.15, p.y);
    ctx.font = `${Math.round(s * 0.3)}px system-ui, "Apple Color Emoji", sans-serif`;
    ctx.fillText("😊", p.x + s * 0.28, p.y);
    ctx.globalAlpha = 1;
  }
}

/** Kid nearest to a screen point (in CSS pixels), if one is close enough. */
export function kidAtPoint(park: Park, px: number, py: number, s: number): Kid | null {
  let best: Kid | null = null;
  let bestD = Infinity;
  for (const k of park.kids) {
    const p = toScreen(k.x, k.y, k.z, s);
    // Hit box covers the body, from the feet up to the head.
    const dx = px - p.x;
    const dy = py - (p.y - s * 0.45);
    const d = Math.hypot(dx, dy * 0.7);
    if (d < s * 0.45 && d < bestD) {
      best = k;
      bestD = d;
    }
  }
  return best;
}

/** Draw a single kid portrait (for the creator preview). */
export function drawKidPortrait(ctx: Ctx, look: KidLook, size: number, dpr: number, t: number) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  const u = size * 0.95;
  shadow(ctx, size / 2, size * 0.9, u * 0.2, u * 0.06, 0.2);
  drawKidFigure(ctx, look, size / 2, size * 0.9, u, Math.floor(t / 1600) % 3 === 2 ? "wave" : "stand", 1, 0, t);
}

/**
 * A postcard picture of the park the player owns, for the picture puzzle.
 * Returns a PNG data URL (w × h CSS pixels).
 */
export function drawPostcard(park: Park, name: string, w = 640, h = 480): string {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const b = ownedBounds(park);
  const bw = b.x1 - b.x0 + 1;
  const bh = b.y1 - b.y0 + 1 + 1.4;
  const s = Math.max(12, Math.min(w / bw, h / bh));
  const cx = ((b.x0 + b.x1 + 1) / 2) * s;
  const cy = ((b.y0 + b.y1 + 1) / 2 + TOP + 0.3) * s;
  // Leave the visiting van out of the picture.
  const truck = park.truck;
  park.truck = null;
  drawScene(ctx, park, {
    s,
    cam: { x: cx - w / 2, y: cy - h / 2 },
    view: { w, h },
    dpr: 1,
    t: performance.now(),
    name,
    overlay: { kind: "none" },
    selectedKid: null,
    showPlots: false,
  });
  park.truck = truck;
  // "Greetings from…" banner across the top.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const text = `Greetings from ${name}!`;
  ctx.font = `700 ${Math.round(h * 0.07)}px Fredoka, system-ui, sans-serif`;
  const tw = Math.min(w - 40, ctx.measureText(text).width + 40);
  const bh2 = h * 0.12;
  ctx.beginPath();
  ctx.roundRect((w - tw) / 2, h * 0.04, tw, bh2, bh2 / 2);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fill();
  ctx.strokeStyle = "#ec4899";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "#be185d";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h * 0.04 + bh2 / 2 + 2, w - 60);
  return canvas.toDataURL("image/png");
}
