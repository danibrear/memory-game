import { beforeEach, describe, expect, it } from "vitest";
import { mulberry32 } from "~/games/towerdefense/art";
import { COLS, OFFLINE_CAP_MIN, ROWS } from "./config";
import {
  addKid,
  canPlace,
  createPark,
  deserialize,
  emptyPark,
  findPath,
  movePiece,
  offlineSmiles,
  placePiece,
  randomLook,
  rectOf,
  removeInRect,
  removePiece,
  serialize,
  setPath,
  setRandom,
  step,
  unlock,
  walkable,
  type Park,
} from "./engine";

function run(park: Park, ms: number) {
  for (let t = 0; t < ms; t += 50) step(park, 50);
}

beforeEach(() => setRandom(mulberry32(42)));

describe("building", () => {
  it("blocks overlaps, the gate and the edges", () => {
    const park = emptyPark();
    park.smiles = 1000;
    expect(placePiece(park, "jungle", 0, 0)).not.toBeNull();
    expect(canPlace(park, "sandbox", 2, 2)).toBe(false);
    expect(canPlace(park, "sandbox", 3, 0)).toBe(true);
    expect(canPlace(park, "swings", COLS - 2, 0)).toBe(false);
    expect(canPlace(park, "bench", 11, ROWS - 1)).toBe(false);
  });

  it("locks extras until they're bought with smiles", () => {
    const park = emptyPark();
    expect(placePiece(park, "spring", 0, 0)).toBeNull();
    expect(unlock(park, "spring")).toBe(false);
    park.smiles = 100;
    expect(unlock(park, "spring")).toBe(true);
    expect(park.smiles).toBe(60);
    expect(placePiece(park, "spring", 0, 0)).not.toBeNull();
    expect(park.smiles).toBe(50);
  });

  it("charges to build and refunds half on removal", () => {
    const park = emptyPark();
    park.smiles = 14;
    expect(placePiece(park, "slide", 0, 0)).toBeNull(); // costs 15
    park.smiles = 15;
    const slide = placePiece(park, "slide", 0, 0)!;
    expect(park.smiles).toBe(0);
    expect(removePiece(park, slide.uid)).toBe(7);
    expect(park.smiles).toBe(7);
  });

  it("moves and removes pieces and frees their tiles", () => {
    const park = emptyPark();
    park.smiles = 1000;
    const p = placePiece(park, "sandbox", 0, 0)!;
    expect(movePiece(park, p.uid, 5, 5)).toBe(true);
    expect(walkable(park, 0, 0)).toBe(true);
    expect(walkable(park, 5, 5)).toBe(false);
    expect(removePiece(park, p.uid)).toBeGreaterThanOrEqual(0);
    expect(walkable(park, 5, 5)).toBe(true);
  });

  it("clears everything in a box at once", () => {
    const park = emptyPark();
    park.smiles = 1000;
    placePiece(park, "bench", 0, 0);
    placePiece(park, "bench", 3, 0);
    placePiece(park, "jungle", 10, 5);
    setPath(park, 1, 2, true);
    const before = park.smiles;
    const r = removeInRect(park, rectOf({ x: 0, y: 0 }, { x: 4, y: 3 }));
    expect(r.pieces.length).toBe(2);
    expect(r.paths).toBe(1);
    expect(park.pieces.map((p) => p.type)).toEqual(["jungle"]);
    expect(park.smiles).toBe(before + 8);
    expect(park.paths[2 * COLS + 1]).toBe(0);
  });

  it("can't paint a path under equipment", () => {
    const park = emptyPark();
    park.smiles = 1000;
    placePiece(park, "bench", 0, 0);
    expect(setPath(park, 0, 0, true)).toBe(false);
    expect(setPath(park, 0, 1, true)).toBe(true);
  });
});

describe("path finding", () => {
  it("walks around a wall", () => {
    const park = emptyPark();
    park.smiles = 1000;
    // A wall of benches across row 5 with a gap at the far right.
    for (let x = 0; x < COLS - 2; x += 2) placePiece(park, "bench", x, 5);
    const path = findPath(park, { x: 1, y: 8 }, { x: 1, y: 2 })!;
    expect(path).not.toBeNull();
    expect(path.some((p) => p.y === 5 && p.x >= COLS - 2)).toBe(true);
    expect(path.at(-1)).toEqual({ x: 1, y: 2 });
  });

  it("prefers painted paths", () => {
    const park = emptyPark();
    for (let x = 0; x < COLS; x++) setPath(park, x, 0, true);
    const path = findPath(park, { x: 0, y: 1 }, { x: COLS - 1, y: 1 })!;
    const onPath = path.filter((p) => p.y === 0).length;
    expect(onPath).toBeGreaterThan(8);
  });

  it("returns null when boxed in", () => {
    const park = emptyPark();
    park.smiles = 1000;
    placePiece(park, "bench", 0, 1);
    placePiece(park, "bench", 1, 0);
    expect(findPath(park, { x: 0, y: 0 }, { x: 5, y: 5 })).toBeNull();
  });
});

describe("kids", () => {
  it("walk in, play and earn smiles", () => {
    const park = createPark();
    addKid(park, { name: "Test", look: randomLook(), own: true });
    run(park, 60_000);
    expect(park.totalPlays).toBeGreaterThan(3);
    expect(park.smiles).toBeGreaterThan(3);
    expect(park.kids.length).toBeGreaterThan(1); // visitors showed up
  });

  it("pair up on the seesaw", () => {
    const park = emptyPark();
    park.smiles = 1000;
    placePiece(park, "seesaw", 5, 3);
    addKid(park, { name: "A", look: randomLook(), own: true });
    addKid(park, { name: "B", look: randomLook(), own: true });
    park.spawnT = Infinity;
    let together = false;
    for (let t = 0; t < 30_000 && !together; t += 50) {
      step(park, 50);
      together = park.kids.filter((k) => k.state === "play").length === 2;
    }
    expect(together).toBe(true);
  });

  it("use every kind of equipment", () => {
    const park = emptyPark();
    park.smiles = 100000;
    const plays = ["monkey", "tire", "wall", "trampoline", "playhouse", "hopscotch", "picnic", "icecream"] as const;
    let x = 0;
    for (const t of plays) {
      unlock(park, t);
      expect(placePiece(park, t, x, 2)).not.toBeNull();
      x += 3;
    }
    for (let i = 0; i < 12; i++) addKid(park, { name: `K${i}`, look: randomLook(), own: true });
    park.spawnT = Infinity;
    const used = new Set<string>();
    for (let t = 0; t < 120_000; t += 50) {
      step(park, 50);
      for (const k of park.kids) {
        if (k.state === "play" && k.target) {
          const p = park.pieces.find((pc) => pc.uid === k.target!.uid);
          if (p) used.add(p.type);
          expect(Number.isFinite(k.x) && Number.isFinite(k.y) && Number.isFinite(k.z)).toBe(true);
        }
      }
    }
    expect(plays.filter((t) => !used.has(t))).toEqual([]);
  });

  it("let go of equipment that gets removed", () => {
    const park = emptyPark();
    park.smiles = 1000;
    const p = placePiece(park, "jungle", 5, 3)!;
    addKid(park, { name: "A", look: randomLook(), own: true });
    park.spawnT = Infinity;
    for (let t = 0; t < 20_000 && park.kids[0].state !== "play"; t += 50) step(park, 50);
    expect(park.kids[0].state).toBe("play");
    removePiece(park, p.uid);
    expect(park.kids[0].target).toBeNull();
    run(park, 2000);
    const k = park.kids[0];
    expect(walkable(park, Math.floor(k.x), Math.floor(k.y))).toBe(true);
  });
});

describe("saving", () => {
  it("round-trips the park and the player's own kids", () => {
    const park = createPark();
    addKid(park, { name: "Mine", look: randomLook(), own: true, favorite: "slide" });
    park.smiles = 77;
    run(park, 15_000);
    const saved = JSON.parse(JSON.stringify(serialize(park, 1000)));
    const back = deserialize(saved);
    expect(back.pieces.map((p) => p.type)).toEqual(park.pieces.map((p) => p.type));
    expect(back.kids.map((k) => k.name)).toEqual(["Mine"]);
    expect(back.kids[0].favorite).toBe("slide");
    expect(back.paths).toEqual(park.paths);
    expect(back.smiles).toBe(park.smiles);
  });

  it("loads an old 16-wide save with its paths in the same places", () => {
    const old = { v: 1 as const, pieces: [{ uid: 1, type: "bench" as const, x: 2, y: 2 }], paths: [3 * 16 + 5], kids: [], smiles: 9, totalSmiles: 9, totalPlays: 0, unlocked: [], lastSeen: 0 };
    const park = deserialize(old);
    expect(park.paths[3 * COLS + 5]).toBe(1);
    expect(park.paths.reduce((a, b) => a + b, 0)).toBe(1);
    expect(park.pieces[0].type).toBe("bench");
  });

  it("caps offline earnings", () => {
    const park = createPark();
    expect(offlineSmiles(park, 60_000)).toBe(0);
    const day = offlineSmiles(park, 24 * 3600_000);
    expect(day).toBe(offlineSmiles(park, OFFLINE_CAP_MIN * 60_000));
    expect(day).toBeGreaterThan(0);
  });
});
