/**
 * Playground Pals' save file and the vault that keeps restore points for it.
 * See `~/storage/saveVault` for how the vault works.
 *
 * Two version numbers live in a save. `park.v` is the park's own layout version,
 * which `deserialize` in the engine converts. The `v` next to it belongs to the
 * vault and covers everything else; saves from before the vault don't have one.
 */
import { APP_BUILD } from "~/storage/appBuild";
import { createVault, type RestorePoint, type StorageLike } from "~/storage/saveVault";
import { deserialize, type SavedPark } from "./engine";

export const SAVE_KEY = "playground-pals";
export const SAVE_VERSION = 1;
export const DEFAULT_NAME = "Playground Pals";

export interface Save {
  park: SavedPark | null;
  muted: boolean;
  name: string;
}

/** What a restore point shows the player. */
export interface SaveSummary {
  name: string;
  smiles: number;
  pieces: number;
  kids: number;
}

export type SavePoint = RestorePoint<SaveSummary>;

export function saveFromRaw(raw: Record<string, unknown>): Save {
  return {
    park: (raw.park as SavedPark | null | undefined) ?? null,
    muted: raw.muted === true,
    name: typeof raw.name === "string" && raw.name ? raw.name : DEFAULT_NAME,
  };
}

const LISTS = ["pieces", "paths", "kids", "unlocked", "owned", "goalsDone"] as const;
const NUMBERS = ["smiles", "totalSmiles", "totalPlays"] as const;

/** Throws if the game could not open this save. */
export function checkSave(save: Save): void {
  const park = save.park;
  if (park === null) return;
  if (typeof park !== "object" || Array.isArray(park)) throw new Error("park is not an object");
  // Missing fields are fine (older parks didn't have them all); wrong ones aren't.
  for (const key of LISTS) {
    if (park[key] != null && !Array.isArray(park[key])) throw new Error(`${key} is not a list`);
  }
  for (const key of NUMBERS) {
    if (park[key] != null && !Number.isFinite(park[key])) throw new Error(`${key} is not a number`);
  }
  // The real test: the engine builds a park from it.
  deserialize(park);
}

/** A brand new park nobody has played in isn't worth a restore point. */
export function hasProgress(save: Save): boolean {
  return save.park !== null && ((save.park.totalPlays ?? 0) > 0 || (save.park.kids ?? []).length > 0);
}

export function summarize(save: Save): SaveSummary {
  return {
    name: save.name,
    smiles: Math.max(0, Math.floor(save.park?.smiles ?? 0)),
    pieces: save.park?.pieces?.length ?? 0,
    kids: save.park?.kids?.length ?? 0,
  };
}

export function createPlaygroundVault(storage: StorageLike, now: () => number = Date.now) {
  return createVault<Save, SaveSummary>(
    {
      key: SAVE_KEY,
      version: SAVE_VERSION,
      // 0 → 1 changed nothing but the stamp, which the vault adds when it writes.
      migrations: {},
      fromRaw: saveFromRaw,
      check: checkSave,
      hasProgress,
      summarize,
      build: APP_BUILD,
      // A restored park is as old as the day it was saved; don't pay "while you were
      // away" smiles for the gap.
      onRestore: (save) => ({ ...save, park: save.park && { ...save.park, lastSeen: now() } }),
      now,
    },
    storage,
  );
}
