// ─── Playground Pals: "Scoop Shop" mini game (pure logic, no DOM) ────────────
// Kids line up at the ice cream truck and show the cone they want. The player
// stacks the same scoops (bottom to top) and adds the topping, then serves it.

export type FlavorId = "vanilla" | "strawberry" | "chocolate" | "mint" | "blueberry" | "mango";
export type ToppingId = "none" | "sprinkles" | "cherry";

export interface Flavor {
  id: FlavorId;
  name: string;
  color: string;
  /** Darker rim for the drip and outline. */
  shade: string;
  /** Dots on the scoop (mint chips etc). */
  chips?: string;
}

export const FLAVORS: Flavor[] = [
  { id: "vanilla", name: "Vanilla", color: "#fff3c4", shade: "#ecd58a" },
  { id: "strawberry", name: "Strawberry", color: "#f9a8c9", shade: "#e7739f" },
  { id: "chocolate", name: "Chocolate", color: "#9a6440", shade: "#6f4127" },
  { id: "mint", name: "Mint Chip", color: "#a7f0cf", shade: "#5fcf9f", chips: "#3f2a1d" },
  { id: "blueberry", name: "Blueberry", color: "#a5c8ff", shade: "#6b97e6" },
  { id: "mango", name: "Mango", color: "#ffc276", shade: "#ee9a3a" },
];
export const FLAVOR: Record<FlavorId, Flavor> = Object.fromEntries(FLAVORS.map((f) => [f.id, f])) as Record<
  FlavorId,
  Flavor
>;

export const TOPPINGS: { id: Exclude<ToppingId, "none">; name: string }[] = [
  { id: "sprinkles", name: "Sprinkles" },
  { id: "cherry", name: "Cherry" },
];

export const MAX_SCOOPS = 3;

export interface Order {
  scoops: FlavorId[];
  topping: ToppingId;
}

export interface Cone {
  scoops: FlavorId[];
  topping: ToppingId;
}

export const emptyCone = (): Cone => ({ scoops: [], topping: "none" });

/**
 * The n-th order of a visit (0-based). Starts with one scoop so it's easy to
 * learn, then grows to two and three scoops and adds toppings.
 */
export function makeOrder(n: number, rand: () => number = Math.random): Order {
  const most = n < 2 ? 1 : n < 4 ? 2 : MAX_SCOOPS;
  const least = n < 5 ? 1 : 2;
  const count = least + Math.floor(rand() * (most - least + 1));
  const scoops: FlavorId[] = [];
  for (let i = 0; i < count; i++) scoops.push(FLAVORS[Math.floor(rand() * FLAVORS.length)].id);
  let topping: ToppingId = "none";
  if (n >= 3 && rand() < 0.6) topping = rand() < 0.5 ? "sprinkles" : "cherry";
  return { scoops, topping };
}

export function addScoop(cone: Cone, f: FlavorId): Cone {
  if (cone.scoops.length >= MAX_SCOOPS) return cone;
  return { ...cone, scoops: [...cone.scoops, f] };
}

export function setTopping(cone: Cone, t: ToppingId): Cone {
  if (!cone.scoops.length) return cone;
  return { ...cone, topping: cone.topping === t ? "none" : t };
}

/** Take off the last thing added: the topping first, then the top scoop. */
export function undo(cone: Cone): Cone {
  if (cone.topping !== "none") return { ...cone, topping: "none" };
  return { ...cone, scoops: cone.scoops.slice(0, -1) };
}

export function matches(order: Order, cone: Cone) {
  return (
    order.topping === cone.topping &&
    order.scoops.length === cone.scoops.length &&
    order.scoops.every((f, i) => cone.scoops[i] === f)
  );
}

/** What's different, in kid-friendly words, to help fix a wrong cone. */
export function hint(order: Order, cone: Cone): string {
  if (cone.scoops.length < order.scoops.length) return "I want more scoops!";
  if (cone.scoops.length > order.scoops.length) return "That's too many scoops!";
  const wrong = order.scoops.findIndex((f, i) => cone.scoops[i] !== f);
  if (wrong >= 0) {
    const where = order.scoops.length === 1 ? "" : wrong === 0 ? " on the bottom" : wrong === order.scoops.length - 1 ? " on top" : " in the middle";
    return `I wanted ${FLAVOR[order.scoops[wrong]].name.toLowerCase()}${where}!`;
  }
  if (order.topping === "none") return "No topping for me, please!";
  return `Can I have ${order.topping === "cherry" ? "a cherry" : "sprinkles"} on top?`;
}

/** Smiles for a served cone. A first-try cone earns a bonus, plus a streak bonus. */
export function reward(order: Order, firstTry: boolean, streak: number) {
  const base = 3 + order.scoops.length * 2 + (order.topping === "none" ? 0 : 2);
  return base + (firstTry ? 2 + Math.min(5, streak) : 0);
}

/** How many kids line up this visit. */
export const lineLength = (waiting: number) => Math.max(4, Math.min(8, waiting));
