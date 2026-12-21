// ─── Playground Pals: "Lost & Found" matching game (pure logic, no DOM) ──────
// A kid lost their toys. Flip two cards at a time to find matching pairs.

export interface Toy {
  id: string;
  name: string;
  emoji: string;
  /** Card face color. */
  color: string;
}

export const TOYS: Toy[] = [
  { id: "teddy", name: "Teddy bear", emoji: "🧸", color: "#fde68a" },
  { id: "ball", name: "Ball", emoji: "⚽", color: "#bbf7d0" },
  { id: "duck", name: "Rubber duck", emoji: "🦆", color: "#bae6fd" },
  { id: "kite", name: "Kite", emoji: "🪁", color: "#fbcfe8" },
  { id: "car", name: "Toy car", emoji: "🚗", color: "#fecaca" },
  { id: "dino", name: "Dinosaur", emoji: "🦕", color: "#d9f99d" },
  { id: "robot", name: "Robot", emoji: "🤖", color: "#e9d5ff" },
  { id: "bucket", name: "Sand bucket", emoji: "🪣", color: "#fed7aa" },
];

export interface Card {
  /** Position in the deck. */
  i: number;
  toy: Toy;
}

/** How many pairs to find: a gentle start, more as she gets used to it. */
export const pairsFor = (found: number) => (found < 2 ? 4 : found < 5 ? 5 : 6);

export function makeDeck(pairs: number, rand: () => number = Math.random): Card[] {
  const pool = [...TOYS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const toys = pool.slice(0, Math.min(pairs, pool.length));
  const deck = [...toys, ...toys];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.map((toy, i) => ({ i, toy }));
}

export const isPair = (a: Card, b: Card) => a.i !== b.i && a.toy.id === b.toy.id;

/** Smiles for finding every toy: more pairs pay more, and fewer misses add a bonus. */
export function memoryReward(pairs: number, misses: number) {
  return 6 + pairs * 3 + Math.max(0, pairs * 2 - misses);
}
