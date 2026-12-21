// ─── Playground Pals: "Tag" (pure logic, no DOM) ────────────────────────────
// A few kids from the park play tag on the grass. One kid is "it". When "it"
// touches someone, that kid becomes "it". The player runs with the arrow keys
// (or WASD), or by tapping / holding the field to run toward that spot.
//
// Made for a young player: being caught never costs anything, "it" pauses
// before chasing, and kids who are being chased for a long time get tired,
// so she always catches someone in the end.

import type { KidLook } from "./config";

/** Field size in tiles. */
export const FIELD_W = 16;
export const FIELD_H = 10;
/** Tiles per second. */
export const PLAYER_SPEED = 4.4;
/** Touching distance, in tiles. */
export const TAG_REACH = 0.8;
/** The new "it" counts to three before they can tag. */
export const IT_PAUSE_MS = 1500;
/** Whoever just tagged can't be tagged straight back. */
export const NO_TAGBACK_MS = 2500;
/** Smiles from one game at most, so tag stays a treat and not a smile farm. */
export const TAG_MAX_SMILES = 60;
export const TAG_SMILES = 3;
/** Free running earns a smile this often. */
export const ESCAPE_EVERY_MS = 6000;

export interface Runner {
  id: number;
  name: string;
  look: KidLook;
  player: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  /** Walk cycle clock (seconds). */
  anim: number;
  /** Where a kid who isn't being chased is strolling to. */
  goal: { x: number; y: number };
  goalMs: number;
}

export type TagEvent =
  | { kind: "start"; it: number }
  | { kind: "caught"; by: number }
  | { kind: "tagged"; who: number }
  | { kind: "npc"; by: number; who: number };

export interface TagState {
  runners: Runner[];
  /** Runner id of whoever is "it". */
  it: number;
  /** ms until "it" may tag (the count to three). */
  itPause: number;
  /** Runner id who can't be tagged back yet, and for how long. */
  safe: { id: number; ms: number } | null;
  /** How long the current chase has gone on, ms. Drives tiring and boosts. */
  chaseMs: number;
  /** ms since the player last earned a running smile. */
  runMs: number;
  tags: number;
  caught: number;
  smiles: number;
  time: number;
  events: TagEvent[];
}

export interface TagPlayer {
  name: string;
  look: KidLook;
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const clampTo = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const M = 0.6;

function randomGoal(rand: () => number) {
  return { x: M + rand() * (FIELD_W - 2 * M), y: M + rand() * (FIELD_H - 2 * M) };
}

/** A new game: the player on the left, the first "it" (never the player) on the far right. */
export function newTag(player: TagPlayer, others: TagPlayer[], rand: () => number = Math.random): TagState {
  const make = (id: number, p: TagPlayer, x: number, y: number, isPlayer: boolean): Runner => ({
    id,
    name: p.name,
    look: p.look,
    player: isPlayer,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: x < FIELD_W / 2 ? 1 : -1,
    anim: rand() * 3,
    goal: randomGoal(rand),
    goalMs: 0,
  });
  const runners = [make(0, player, 2.5, FIELD_H / 2, true)];
  const spots = [
    [FIELD_W - 2.5, FIELD_H / 2],
    [FIELD_W / 2, 2],
    [FIELD_W / 2, FIELD_H - 2],
    [FIELD_W - 4.5, 2.2],
    [FIELD_W - 4.5, FIELD_H - 2.2],
  ];
  others.slice(0, spots.length).forEach((o, i) => runners.push(make(i + 1, o, spots[i][0], spots[i][1], false)));
  const it = runners.length > 1 ? 1 : 0;
  return {
    runners,
    it,
    itPause: IT_PAUSE_MS,
    safe: null,
    chaseMs: 0,
    runMs: 0,
    tags: 0,
    caught: 0,
    smiles: 0,
    time: 0,
    events: [{ kind: "start", it }],
  };
}

export const runner = (s: TagState, id: number) => s.runners.find((r) => r.id === id)!;
export const playerIsIt = (s: TagState) => runner(s, s.it).player;

/**
 * Speed of a computer kid, as a share of the player's. "It" speeds up a little
 * the longer the player stays free (so it stays exciting); kids being chased
 * by the player slow down the longer she chases (so she always gets one).
 */
export function npcSpeed(s: TagState, r: Runner) {
  if (r.id === s.it) return 0.58 + Math.min(0.2, (s.chaseMs / 1000) * 0.012);
  if (playerIsIt(s)) return Math.max(0.3, 0.68 - (s.chaseMs / 1000) * 0.03);
  return 0.62;
}

/** Who "it" runs after: the nearest kid who can be tagged. */
function chaseTarget(s: TagState, it: Runner) {
  let best: Runner | null = null;
  let bestD = Infinity;
  for (const r of s.runners) {
    if (r.id === it.id || (s.safe && s.safe.id === r.id)) continue;
    // A small nudge toward the player so she gets to play, not just watch.
    const d = dist(r, it) - (r.player ? 1.5 : 0);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

function addSmiles(s: TagState, n: number) {
  const add = Math.max(0, Math.min(n, TAG_MAX_SMILES - s.smiles));
  s.smiles += add;
}

/**
 * Advance the game. `input` is the player's run direction (length 0 to 1).
 * Returns the events that happened this step (also left in s.events).
 */
export function stepTag(s: TagState, dtMs: number, input: { dx: number; dy: number } | null, rand: () => number = Math.random) {
  s.events = [];
  const dt = Math.min(dtMs, 50) / 1000;
  s.time += dtMs;
  s.itPause = Math.max(0, s.itPause - dtMs);
  if (s.safe) {
    s.safe.ms -= dtMs;
    if (s.safe.ms <= 0) s.safe = null;
  }
  if (s.itPause <= 0) s.chaseMs += dtMs;

  const it = runner(s, s.it);
  for (const r of s.runners) {
    let tx = 0;
    let ty = 0;
    let speed = PLAYER_SPEED * npcSpeed(s, r);
    if (r.player) {
      tx = input?.dx ?? 0;
      ty = input?.dy ?? 0;
      const len = Math.hypot(tx, ty);
      if (len > 1) {
        tx /= len;
        ty /= len;
      }
      speed = PLAYER_SPEED;
    } else if (r.id === s.it) {
      const target = s.itPause > 0 ? null : chaseTarget(s, r);
      if (target) {
        const d = dist(target, r) || 1;
        tx = (target.x - r.x) / d;
        ty = (target.y - r.y) / d;
      }
    } else {
      const d = dist(r, it);
      const scared = d < (playerIsIt(s) ? 3.4 : 3) && !(s.safe && s.safe.id === r.id);
      if (scared) {
        // Run away from "it", and away from the fence so nobody gets stuck.
        tx = (r.x - it.x) / (d || 1);
        ty = (r.y - it.y) / (d || 1);
        const wall = 1.6;
        if (r.x < wall) tx += (wall - r.x) / wall;
        if (r.x > FIELD_W - wall) tx -= (r.x - (FIELD_W - wall)) / wall;
        if (r.y < wall) ty += (wall - r.y) / wall;
        if (r.y > FIELD_H - wall) ty -= (r.y - (FIELD_H - wall)) / wall;
      } else {
        r.goalMs -= dtMs;
        if (r.goalMs <= 0 || dist(r, r.goal) < 0.3) {
          r.goal = randomGoal(rand);
          r.goalMs = 2000 + rand() * 2500;
        }
        const g = dist(r, r.goal) || 1;
        tx = (r.goal.x - r.x) / g;
        ty = (r.goal.y - r.y) / g;
        speed *= 0.55;
      }
      const len = Math.hypot(tx, ty);
      if (len > 0) {
        tx /= len;
        ty /= len;
      }
    }
    // Ease velocity toward the wanted direction so turns look natural.
    const ease = Math.min(1, dt * 10);
    r.vx += (tx * speed - r.vx) * ease;
    r.vy += (ty * speed - r.vy) * ease;
    r.x = clampTo(r.x + r.vx * dt, M, FIELD_W - M);
    r.y = clampTo(r.y + r.vy * dt, M, FIELD_H - M);
    const moving = Math.hypot(r.vx, r.vy) > 0.3;
    if (moving) r.anim += dt * (0.6 + Math.hypot(r.vx, r.vy) / PLAYER_SPEED);
    if (Math.abs(r.vx) > 0.2) r.facing = r.vx > 0 ? 1 : -1;
  }

  // Tag!
  if (s.itPause <= 0) {
    const tagger = runner(s, s.it);
    for (const r of s.runners) {
      if (r.id === tagger.id || (s.safe && s.safe.id === r.id)) continue;
      if (dist(r, tagger) > TAG_REACH) continue;
      if (tagger.player) {
        s.tags++;
        addSmiles(s, TAG_SMILES);
        s.events.push({ kind: "tagged", who: r.id });
      } else if (r.player) {
        s.caught++;
        s.events.push({ kind: "caught", by: tagger.id });
      } else {
        s.events.push({ kind: "npc", by: tagger.id, who: r.id });
      }
      s.it = r.id;
      s.itPause = IT_PAUSE_MS;
      s.safe = { id: tagger.id, ms: NO_TAGBACK_MS };
      s.chaseMs = 0;
      s.runMs = 0;
      break;
    }
  }

  // Running free earns a smile now and then.
  if (!playerIsIt(s)) {
    s.runMs += dtMs;
    if (s.runMs >= ESCAPE_EVERY_MS) {
      s.runMs -= ESCAPE_EVERY_MS;
      addSmiles(s, 1);
    }
  }
  return s.events;
}

/** Direction from the player toward a point on the field, slowing to a stop on arrival. */
export function towardPoint(s: TagState, x: number, y: number) {
  const p = s.runners.find((r) => r.player)!;
  const dx = x - p.x;
  const dy = y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.15) return { dx: 0, dy: 0 };
  const k = Math.min(1, d / 0.6) / d;
  return { dx: dx * k, dy: dy * k };
}
