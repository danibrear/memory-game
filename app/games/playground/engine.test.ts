import { beforeEach, describe, expect, it } from "vitest";
import { mulberry32 } from "~/games/towerdefense/art";
import { LOST_FIRST_MS, CHUNK, COLS, GATE_TILES, TRUCK_FIRST_MS, TRUCK_PARK_X, TRUCK_STAY_MS, OFFLINE_CAP_MIN, START_ORIGIN, landPrice } from "./config";
import { activeGoals, claimGift, claimGoal, giftReady, giftValue } from "./goals";
import {
  addKid,
  buyPlot,
  callTruck,
  closeTruck,
  findToys,
  restoreLayout,
  sameLayout,
  snapshotLayout,
  finishPuzzle,
  lostKid,
  serveKid,
  truckFans,
  buyablePlots,
  collectSparkle,
  nextLandPrice,
  owns,
  parkStars,
  smileMultiplier,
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

// The starting park is a 24x16 patch whose top-left tile is START_ORIGIN.
const O = START_ORIGIN;
const W = 24;
const H = 16;

function run(park: Park, ms: number) {
  for (let t = 0; t < ms; t += 50) step(park, 50);
}

beforeEach(() => setRandom(mulberry32(42)));

describe("building", () => {
  it("blocks overlaps, the gate and land you don't own", () => {
    const park = emptyPark();
    park.smiles = 1000;
    expect(placePiece(park, "jungle", O.x, O.y)).not.toBeNull();
    expect(canPlace(park, "sandbox", O.x + 2, O.y + 2)).toBe(false);
    expect(canPlace(park, "sandbox", O.x + 3, O.y)).toBe(true);
    expect(canPlace(park, "swings", O.x + W - 2, O.y)).toBe(false); // runs off the owned land
    expect(canPlace(park, "bench", O.x - 1, O.y)).toBe(false); // land not bought yet
    expect(canPlace(park, "bench", GATE_TILES[0][0], GATE_TILES[0][1])).toBe(false);
  });

  it("locks extras until they're bought with smiles", () => {
    const park = emptyPark();
    expect(placePiece(park, "spring", O.x, O.y)).toBeNull();
    expect(unlock(park, "spring")).toBe(false);
    park.smiles = 100;
    expect(unlock(park, "spring")).toBe(true);
    expect(park.smiles).toBe(60);
    expect(placePiece(park, "spring", O.x, O.y)).not.toBeNull();
    expect(park.smiles).toBe(50);
  });

  it("charges to build and refunds half on removal", () => {
    const park = emptyPark();
    park.smiles = 14;
    expect(placePiece(park, "slide", O.x, O.y)).toBeNull(); // costs 15
    park.smiles = 15;
    const slide = placePiece(park, "slide", O.x, O.y)!;
    expect(park.smiles).toBe(0);
    expect(removePiece(park, slide.uid)).toBe(7);
    expect(park.smiles).toBe(7);
  });

  it("moves and removes pieces and frees their tiles", () => {
    const park = emptyPark();
    park.smiles = 1000;
    const p = placePiece(park, "sandbox", O.x, O.y)!;
    expect(movePiece(park, p.uid, O.x + 5, O.y + 5)).toBe(true);
    expect(walkable(park, O.x, O.y)).toBe(true);
    expect(walkable(park, O.x + 5, O.y + 5)).toBe(false);
    expect(removePiece(park, p.uid)).toBeGreaterThanOrEqual(0);
    expect(walkable(park, O.x + 5, O.y + 5)).toBe(true);
  });

  it("clears everything in a box at once", () => {
    const park = emptyPark();
    park.smiles = 1000;
    placePiece(park, "bench", O.x, O.y);
    placePiece(park, "bench", O.x + 3, O.y);
    placePiece(park, "jungle", O.x + 10, O.y + 5);
    setPath(park, O.x + 1, O.y + 2, true);
    const before = park.smiles;
    const r = removeInRect(park, rectOf({ x: O.x, y: O.y }, { x: O.x + 4, y: O.y + 3 }));
    expect(r.pieces.length).toBe(2);
    expect(r.paths).toBe(1);
    expect(park.pieces.map((p) => p.type)).toEqual(["jungle"]);
    expect(park.smiles).toBe(before + 8);
    expect(park.paths[(O.y + 2) * COLS + O.x + 1]).toBe(0);
  });

  it("can't paint a path under equipment", () => {
    const park = emptyPark();
    park.smiles = 1000;
    placePiece(park, "bench", O.x, O.y);
    expect(setPath(park, O.x, O.y, true)).toBe(false);
    expect(setPath(park, O.x, O.y + 1, true)).toBe(true);
    expect(setPath(park, O.x - 1, O.y + 1, true)).toBe(false);
  });
});

describe("path finding", () => {
  it("walks around a wall", () => {
    const park = emptyPark();
    park.smiles = 1000;
    // A wall of benches across row 5 with a gap at the far right.
    for (let x = 0; x < W - 2; x += 2) placePiece(park, "bench", O.x + x, O.y + 5);
    const path = findPath(park, { x: O.x + 1, y: O.y + 8 }, { x: O.x + 1, y: O.y + 2 })!;
    expect(path).not.toBeNull();
    expect(path.some((p) => p.y === O.y + 5 && p.x >= O.x + W - 2)).toBe(true);
    expect(path.at(-1)).toEqual({ x: O.x + 1, y: O.y + 2 });
  });

  it("prefers painted paths", () => {
    const park = emptyPark();
    for (let x = 0; x < W; x++) setPath(park, O.x + x, O.y, true);
    const path = findPath(park, { x: O.x, y: O.y + 1 }, { x: O.x + W - 1, y: O.y + 1 })!;
    const onPath = path.filter((p) => p.y === O.y).length;
    expect(onPath).toBeGreaterThan(8);
  });

  it("returns null when boxed in", () => {
    const park = emptyPark();
    park.smiles = 1000;
    // The owned corner tile, walled in by two benches.
    placePiece(park, "bench", O.x, O.y + 1);
    placePiece(park, "bench", O.x + 1, O.y);
    expect(findPath(park, { x: O.x, y: O.y }, { x: O.x + 5, y: O.y + 5 })).toBeNull();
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
    placePiece(park, "seesaw", O.x + 5, O.y + 3);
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
    park.nextTruck = Infinity;
    const plays = ["monkey", "tire", "wall", "trampoline", "playhouse", "hopscotch", "picnic", "icecream"] as const;
    let x = O.x;
    for (const t of plays) {
      unlock(park, t);
      expect(placePiece(park, t, x, O.y + 2)).not.toBeNull();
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
    const p = placePiece(park, "jungle", O.x + 5, O.y + 3)!;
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
    // Old parks move into the middle of the bigger world.
    expect(park.paths[(O.y + 3) * COLS + O.x + 5]).toBe(1);
    expect(park.paths.reduce((a, b) => a + b, 0)).toBe(1);
    expect(park.pieces[0]).toMatchObject({ type: "bench", x: O.x + 2, y: O.y + 2 });
    expect(park.landBought).toBe(0);
  });

  it("caps offline earnings", () => {
    const park = createPark();
    expect(offlineSmiles(park, 60_000)).toBe(0);
    const day = offlineSmiles(park, 24 * 3600_000);
    expect(day).toBe(offlineSmiles(park, OFFLINE_CAP_MIN * 60_000));
    expect(day).toBeGreaterThan(0);
  });
});

describe("land", () => {
  it("sells plots next to the park, each a little dearer", () => {
    const park = emptyPark();
    const plots = buyablePlots(park);
    expect(plots.length).toBeGreaterThan(0);
    const { cx, cy } = plots[0];
    expect(owns(park, cx * CHUNK, cy * CHUNK)).toBe(false);
    park.smiles = landPrice(0) - 1;
    expect(buyPlot(park, cx, cy)).toBe(false);
    park.smiles = 1000;
    expect(buyPlot(park, cx, cy)).toBe(true);
    expect(park.smiles).toBe(1000 - landPrice(0));
    expect(owns(park, cx * CHUNK, cy * CHUNK)).toBe(true);
    expect(nextLandPrice(park)).toBeGreaterThan(landPrice(0));
    expect(canPlace(park, "sandbox", cx * CHUNK + 2, cy * CHUNK + 2)).toBe(true);
  });

  it("won't sell land that isn't next to the park", () => {
    const park = emptyPark();
    park.smiles = 1000;
    expect(buyPlot(park, 0, 0)).toBe(false);
    expect(park.smiles).toBe(1000);
  });

  it("keeps bought land after saving", () => {
    const park = emptyPark();
    park.smiles = 1000;
    const { cx, cy } = buyablePlots(park)[0];
    buyPlot(park, cx, cy);
    const back = deserialize(JSON.parse(JSON.stringify(serialize(park, 0))));
    expect(owns(back, cx * CHUNK, cy * CHUNK)).toBe(true);
    expect(back.landBought).toBe(1);
  });
});

describe("rewards", () => {
  it("rates the park with stars that boost smiles", () => {
    const park = emptyPark();
    expect(parkStars(park)).toBe(1);
    expect(smileMultiplier(park)).toBe(1);
    park.smiles = 100000;
    let x = O.x;
    for (const t of ["slide", "swings", "jungle", "sandbox", "seesaw"] as const) {
      placePiece(park, t, x, O.y + 4);
      x += 4;
    }
    expect(parkStars(park)).toBeGreaterThan(1);
    expect(smileMultiplier(park)).toBeGreaterThan(1);
  });

  it("pays out a finished goal once", () => {
    const park = emptyPark();
    park.smiles = 100;
    expect(claimGoal(park, "jungle1")).toBe(0);
    placePiece(park, "jungle", O.x, O.y);
    const ready = activeGoals(park).find((g) => g.goal.id === "jungle1")!;
    expect(ready.ready).toBe(true);
    const before = park.smiles;
    const got = claimGoal(park, "jungle1");
    expect(got).toBeGreaterThan(0);
    expect(park.smiles).toBe(before + got);
    expect(claimGoal(park, "jungle1")).toBe(0);
  });

  it("gives one gift a day and grows with a streak", () => {
    const park = emptyPark();
    const day1 = new Date(2026, 11, 20, 9);
    const day2 = new Date(2026, 11, 21, 9);
    const first = claimGift(park, day1);
    expect(first).toBeGreaterThan(0);
    expect(giftReady(park, day1)).toBe(false);
    expect(claimGift(park, day1)).toBe(0);
    expect(giftValue(park, day2).streak).toBe(2);
    expect(claimGift(park, day2)).toBeGreaterThan(first);
    // Skipping a day resets the streak.
    expect(giftValue(park, new Date(2026, 11, 25, 9)).streak).toBe(1);
  });

  it("drops sparkles that can be collected for smiles", () => {
    const park = createPark();
    for (let i = 0; i < 6; i++) addKid(park, { name: `K${i}`, look: randomLook(), own: true });
    let found = false;
    for (let t = 0; t < 240_000 && !found; t += 50) {
      step(park, 50);
      found = park.sparkles.length > 0;
    }
    expect(found).toBe(true);
    const sp = park.sparkles[0];
    const before = park.smiles;
    expect(collectSparkle(park, sp.id)).toBe(sp.value);
    expect(park.smiles).toBe(before + sp.value);
    expect(park.sparklesCollected).toBe(1);
    expect(collectSparkle(park, sp.id)).toBe(0);
  });
});

describe("ice cream truck", () => {
  it("drives up, draws a crowd, and leaves after a while", () => {
    const park = createPark();
    for (let i = 0; i < 8; i++) addKid(park, { name: `K${i}`, look: randomLook(), own: true });
    let arrived = false;
    for (let t = 0; t < TRUCK_FIRST_MS + 20_000 && !arrived; t += 50) arrived = step(park, 50).truckArrived;
    expect(arrived).toBe(true);
    expect(park.truck).toMatchObject({ phase: "parked", x: TRUCK_PARK_X });
    run(park, 20_000);
    const fans = truckFans(park);
    expect(fans.length).toBeGreaterThan(0);
    for (const k of fans) expect(k.y).toBeGreaterThan(START_ORIGIN.y + 10);
    run(park, TRUCK_STAY_MS);
    expect(park.truck?.phase ?? "gone").not.toBe("parked");
    run(park, 15_000);
    expect(park.truck).toBeNull();
    expect(truckFans(park)).toEqual([]);
    expect(park.nextTruck).toBeGreaterThan(park.time);
  });

  it("serving gives smiles, a treat, and counts for goals", () => {
    const park = createPark();
    const kid = addKid(park, { name: "A", look: randomLook(), own: true, inside: true });
    callTruck(park);
    run(park, 10_000);
    expect(park.truck?.phase).toBe("parked");
    const before = park.smiles;
    serveKid(park, kid.id, 9);
    serveKid(park, -1, 5); // a passer-by
    expect(park.smiles).toBe(before + 14);
    expect(park.icecreamsServed).toBe(2);
    expect(kid.treat).toBe(true);
    expect(truckFans(park)).not.toContain(kid);
    closeTruck(park);
    run(park, 25_000);
    expect(park.truck).toBeNull();
    const back = deserialize(JSON.parse(JSON.stringify(serialize(park, 0))));
    expect(back.icecreamsServed).toBe(2);
  });
});

describe("balloon cart and lost toys", () => {
  it("takes turns with the ice cream truck, and balloons float with kids", () => {
    const park = createPark();
    const kid = addKid(park, { name: "A", look: randomLook(), own: true, inside: true });
    callTruck(park);
    expect(park.truck?.kind).toBe("icecream");
    closeTruck(park);
    Object.assign(park, { truck: null });
    callTruck(park);
    expect(park.truck?.kind).toBe("balloon");
    run(park, 10_000);
    serveKid(park, kid.id, 7, "#ef4444");
    expect(kid.balloon).toBe("#ef4444");
    expect(park.balloonsMade).toBe(1);
    expect(park.icecreamsServed).toBe(0);
    run(park, 5 * 60_000);
    expect(kid.balloon).toBeNull();
  });

  it("a kid loses their toys now and then, and finding them pays", () => {
    const park = createPark();
    park.nextTruck = Infinity;
    for (let i = 0; i < 3; i++) addKid(park, { name: `K${i}`, look: randomLook(), own: true, inside: true });
    let lostEv = null;
    for (let t = 0; t < LOST_FIRST_MS + 5000 && !lostEv; t += 50) lostEv = step(park, 50).kidLost;
    expect(lostEv).not.toBeNull();
    const k = lostKid(park)!;
    expect(k.lost).toBe(true);
    run(park, 20_000);
    expect(lostKid(park)).toBe(k); // still waiting for help
    const before = park.smiles;
    findToys(park, k.id, 18);
    expect(park.smiles).toBe(before + 18);
    expect(lostKid(park)).toBeNull();
    expect(park.toysFound).toBe(1);
    expect(park.nextLost).toBeGreaterThan(park.time);
    const back = deserialize(JSON.parse(JSON.stringify(serialize(park, 0))));
    expect(back.toysFound).toBe(1);
  });
});

describe("mail carrier", () => {
  it("comes third in the rotation, draws no crowd, and counts puzzles", () => {
    const park = createPark();
    park.nextTruck = Infinity;
    for (let i = 0; i < 6; i++) addKid(park, { name: `K${i}`, look: randomLook(), own: true, inside: true });
    const kinds: string[] = [];
    for (let i = 0; i < 3; i++) {
      callTruck(park);
      kinds.push(park.truck!.kind);
      if (i < 2) Object.assign(park, { truck: null });
    }
    expect(kinds).toEqual(["icecream", "balloon", "mail"]);
    run(park, 20_000);
    expect(park.truck?.phase).toBe("parked");
    expect(truckFans(park)).toEqual([]);
    expect(park.puzzleLevel).toBe(0);
    expect(finishPuzzle(park, 20, { pieces: 4, misses: 0 })).toBe(1);
    expect(park.puzzlesDone).toBe(1);
    run(park, 20_000);
    expect(park.truck).toBeNull();
    const back = deserialize(JSON.parse(JSON.stringify(serialize(park, 0))));
    expect(back.puzzlesDone).toBe(1);
    expect(back.puzzleLevel).toBe(1);
  });
});

describe("safe building", () => {
  it("keeps paths under equipment, so taking it away brings them back", () => {
    const park = emptyPark();
    park.smiles = 1000;
    for (let x = 0; x < 6; x++) setPath(park, O.x + x, O.y + 2, true);
    const gym = placePiece(park, "jungle", O.x + 1, O.y + 1)!;
    expect(park.paths[(O.y + 2) * COLS + O.x + 2]).toBe(1);
    removePiece(park, gym.uid);
    expect(park.paths.slice((O.y + 2) * COLS + O.x, (O.y + 2) * COLS + O.x + 6)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it("undo puts builds, moves, removals and paths back exactly", () => {
    const park = emptyPark();
    park.smiles = 1000;
    const slide = placePiece(park, "slide", O.x + 2, O.y + 2)!;
    setPath(park, O.x + 8, O.y + 8, true);
    const before = snapshotLayout(park);

    placePiece(park, "bench", O.x + 10, O.y + 10);
    movePiece(park, slide.uid, O.x + 5, O.y + 5);
    setPath(park, O.x + 9, O.y + 8, true);
    removeInRect(park, rectOf({ x: O.x + 8, y: O.y + 8 }, { x: O.x + 8, y: O.y + 8 }));
    expect(sameLayout(before, snapshotLayout(park))).toBe(false);

    addKid(park, { name: "A", look: randomLook(), own: true, inside: true });
    restoreLayout(park, before);
    expect(sameLayout(before, snapshotLayout(park))).toBe(true);
    expect(park.pieces.map((p) => [p.type, p.x, p.y])).toEqual([["slide", O.x + 2, O.y + 2]]);
    expect(walkable(park, O.x + 10, O.y + 10)).toBe(true);
    expect(walkable(park, O.x + 2, O.y + 2)).toBe(false);
    // A restored piece gets a fresh, working seat list.
    run(park, 30_000);
    expect(park.totalPlays).toBeGreaterThan(0);
  });
});

describe("growing together", () => {
  it("joins flowers, bushes and ponds that share an edge, and only the same kind", async () => {
    const { decorGroups, groupSize, funRating, placePiece, removePiece } = await import("./engine");
    const park = emptyPark();
    park.smiles = 10_000;
    park.unlocked.push("flowers", "bush", "pond");
    const ox = 18;
    const oy = 18;
    const before = funRating(park);
    const f1 = placePiece(park, "flowers", ox, oy)!;
    expect(groupSize(park, f1.uid)).toBe(1);
    const f2 = placePiece(park, "flowers", ox + 1, oy)!;
    placePiece(park, "flowers", ox + 2, oy + 1); // only touches diagonally: not joined
    expect(groupSize(park, f1.uid)).toBe(2);
    expect(groupSize(park, f2.uid)).toBe(2);
    const b = placePiece(park, "bush", ox, oy + 1)!; // touches flowers, but it's a different kind
    expect(groupSize(park, b.uid)).toBe(1);
    const p1 = placePiece(park, "pond", ox + 4, oy)!;
    const p2 = placePiece(park, "pond", ox + 6, oy + 1)!; // shares part of an edge
    expect(groupSize(park, p1.uid)).toBe(2);
    expect(decorGroups(park).groups.map((g) => g.type).sort()).toEqual(["flowers", "pond"]);
    // Joined decorations are worth a bit more than loose ones.
    const loose = 4 * 0.5 + 2 * 2;
    expect(funRating(park) - before).toBeGreaterThan(loose);
    removePiece(park, p2.uid);
    expect(groupSize(park, p1.uid)).toBe(1);
  });
});

describe("upgrades", () => {
  it("costs more each level, keeps its level through saves, and refunds part of it", async () => {
    const { upgradePiece, refundFor, removePiece, placePiece, pieceName } = await import("./engine");
    const { upgradeCost, capacityAt, MAX_LEVEL, landPrice } = await import("./config");
    const park = emptyPark();
    park.smiles = 100_000;
    const slide = placePiece(park, "slide", 18, 18)!;
    const costs = [0, 1, 2].map((l) => upgradeCost("slide", l));
    expect(costs[1]).toBeGreaterThan(costs[0] * 2);
    expect(costs[2]).toBeGreaterThan(costs[1] * 2);
    const before = park.smiles;
    expect(upgradePiece(park, slide.uid)).toBe(true);
    expect(park.smiles).toBe(before - costs[0]);
    expect(pieceName(slide)).toBe("Spiral Slide");
    upgradePiece(park, slide.uid);
    upgradePiece(park, slide.uid);
    expect(slide.level).toBe(MAX_LEVEL);
    expect(pieceName(slide)).toBe("Mega Multi-Slide");
    expect(slide.users).toHaveLength(capacityAt("slide", 3));
    expect(upgradePiece(park, slide.uid)).toBe(false);
    expect(park.upgrades).toBe(3);
    const back = deserialize(JSON.parse(JSON.stringify(serialize(park, 0))));
    expect(back.pieces.find((p) => p.uid === slide.uid)?.level).toBe(3);
    expect(back.pieces.find((p) => p.uid === slide.uid)?.users).toHaveLength(3);
    expect(refundFor("slide", 3)).toBeGreaterThan(refundFor("slide", 0) * 10);
    const s0 = park.smiles;
    removePiece(park, slide.uid);
    expect(park.smiles).toBe(s0 + refundFor("slide", 3));
    // Decorations don't upgrade.
    park.unlocked.push("flowers");
    const f = placePiece(park, "flowers", 30, 18)!;
    expect(upgradePiece(park, f.uid)).toBe(false);
    // Land gets steeply more expensive.
    expect(landPrice(10) - landPrice(9)).toBeGreaterThan(landPrice(2) - landPrice(1));
  });

  it("kids still ride every slide level all the way down", async () => {
    const { upgradePiece, placePiece } = await import("./engine");
    for (const level of [1, 2, 3]) {
      const park = emptyPark();
      park.smiles = 100_000;
      park.pieces.length = 0;
      const slide = placePiece(park, "slide", 20, 20)!;
      for (let i = 0; i < level; i++) upgradePiece(park, slide.uid);
      for (let i = 0; i < 4; i++) addKid(park, { name: `K${i}`, look: randomLook(), own: true, inside: true });
      const plays0 = park.totalPlays;
      run(park, 120_000);
      expect(park.totalPlays).toBeGreaterThan(plays0);
    }
  });
});
