import { describe, expect, it } from "vitest";
import type { StorageLike } from "~/storage/saveVault";
import { createPark, deserialize, serialize } from "./engine";
import { createPlaygroundVault, type Save } from "./saves";

const MAIN = "memory-game-storage-playground-pals";
const DAY = 24 * 60 * 60 * 1000;
const START = new Date(2026, 11, 21, 10).getTime();

function setup() {
  const items = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, v),
    removeItem: (k) => void items.delete(k),
  };
  const clock = { t: START };
  return { items, clock, vault: createPlaygroundVault(storage, () => clock.t) };
}

/** A park she has played in, as the game would save it. */
function played(smiles: number, name = "Rainbow Park", at = START): Save {
  const park = createPark();
  park.smiles = smiles;
  park.totalSmiles = smiles;
  park.totalPlays = 40;
  return { park: serialize(park, at), muted: false, name };
}

describe("Playground saves", () => {
  it("opens a save from before the vault, and keeps a copy of it exactly as it was", () => {
    const { items, vault } = setup();
    const text = JSON.stringify(played(5000));
    items.set(MAIN, text);

    const loaded = vault.load();
    expect(loaded.status).toBe("ok");
    expect(loaded.save?.name).toBe("Rainbow Park");
    expect(deserialize(loaded.save!.park!).smiles).toBe(5000);
    expect(vault.points().map((p) => p.data)).toEqual([text]);
    expect(vault.points()[0].summary).toEqual({ name: "Rainbow Park", smiles: 5000, pieces: 4, kids: 0 });
  });

  it("opens a small park from the first version of the game", () => {
    const { items, vault } = setup();
    const park = { v: 1, pieces: [{ uid: 1, type: "slide", x: 2, y: 2 }], paths: [0, 17], kids: [], smiles: 12, totalPlays: 3 };
    items.set(MAIN, JSON.stringify({ park, muted: true, name: "Mine" }));

    const { status, save } = vault.load();
    expect(status).toBe("ok");
    expect(save?.muted).toBe(true);
    expect(deserialize(save!.park!).pieces).toHaveLength(1);
  });

  const damaged: [string, (text: string) => string][] = [
    ["cut off halfway", (text) => text.slice(0, -20)],
    ["pieces that aren't a list", (text) => text.replace(/"pieces":\[.*?\]/, '"pieces":{}')],
    ["smiles that aren't a number", (text) => text.replace('"smiles":5200', '"smiles":"lots"')],
  ];
  for (const [what, damage] of damaged) {
    it(`brings back the last good park when the save has ${what}`, () => {
      const { items, clock, vault } = setup();
      vault.write(played(5000));
      vault.load();
      vault.write(played(5200));
      const bad = damage(items.get(MAIN)!);
      expect(bad).not.toBe(items.get(MAIN));
      items.set(MAIN, bad);

      clock.t += 3 * DAY;
      const loaded = vault.load();
      expect(loaded.status).toBe("recovered");
      expect(loaded.save?.park?.smiles).toBe(5000);
      // No "while you were away" smiles for the days in between.
      expect(loaded.save?.park?.lastSeen).toBe(clock.t);
      expect(JSON.parse(items.get(`${MAIN}-broken`)!).raw).toBe(bad);
    });
  }

  it("keeps a damaged save aside when there is nothing to go back to", () => {
    const { items, vault } = setup();
    items.set(MAIN, "{oops");
    expect(vault.load()).toEqual({ status: "broken", save: null });
    expect(JSON.parse(items.get(`${MAIN}-broken`)!).raw).toBe("{oops");
  });

  it("goes back to an older park, and can undo that", () => {
    const { clock, vault } = setup();
    vault.write(played(100, "Old Park"));
    vault.load();
    clock.t += DAY;
    vault.write(played(900, "New Park"));

    const old = vault.points()[0];
    expect(vault.restore(old.id)?.name).toBe("Old Park");
    const undo = vault.points().find((p) => p.kind === "restore")!;
    expect(vault.restore(undo.id)?.park?.smiles).toBe(900);
  });

  it("doesn't spend a restore point on a park nobody has played in", () => {
    const { vault } = setup();
    vault.write({ park: serialize(createPark(), START), muted: false, name: "Playground Pals" });
    vault.load();
    expect(vault.points()).toEqual([]);
  });
});
