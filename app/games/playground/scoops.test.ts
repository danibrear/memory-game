import { describe, expect, it } from "vitest";
import { mulberry32 } from "~/games/towerdefense/art";
import { MAX_SCOOPS, addScoop, emptyCone, hint, lineLength, makeOrder, matches, reward, setTopping, undo } from "./scoops";

describe("scoop shop", () => {
  it("starts easy and gets harder down the line", () => {
    const r = mulberry32(7);
    for (let i = 0; i < 20; i++) {
      expect(makeOrder(0, r).scoops.length).toBe(1);
      expect(makeOrder(0, r).topping).toBe("none");
    }
    let maxScoops = 0;
    let toppings = 0;
    for (let i = 0; i < 50; i++) {
      const o = makeOrder(6, r);
      maxScoops = Math.max(maxScoops, o.scoops.length);
      if (o.topping !== "none") toppings++;
      expect(o.scoops.length).toBeGreaterThanOrEqual(2);
    }
    expect(maxScoops).toBe(MAX_SCOOPS);
    expect(toppings).toBeGreaterThan(0);
  });

  it("only matches the same scoops in the same order with the same topping", () => {
    const order = { scoops: ["mint", "chocolate"] as const, topping: "cherry" as const };
    let cone = addScoop(addScoop(emptyCone(), "chocolate"), "mint");
    cone = setTopping(cone, "cherry");
    expect(matches({ ...order, scoops: [...order.scoops] }, cone)).toBe(false);
    expect(hint({ ...order, scoops: [...order.scoops] }, cone)).toBe("I wanted mint chip on the bottom!");
    cone = addScoop(addScoop(emptyCone(), "mint"), "chocolate");
    expect(hint({ ...order, scoops: [...order.scoops] }, cone)).toBe("Can I have a cherry on top?");
    cone = setTopping(cone, "cherry");
    expect(matches({ ...order, scoops: [...order.scoops] }, cone)).toBe(true);
  });

  it("caps scoops, needs a scoop before a topping, and undoes the last thing", () => {
    expect(setTopping(emptyCone(), "sprinkles").topping).toBe("none");
    let c = emptyCone();
    for (let i = 0; i < 5; i++) c = addScoop(c, "vanilla");
    expect(c.scoops.length).toBe(MAX_SCOOPS);
    c = setTopping(c, "sprinkles");
    c = undo(c);
    expect(c.topping).toBe("none");
    expect(c.scoops.length).toBe(3);
    expect(undo(c).scoops.length).toBe(2);
  });

  it("pays more for bigger cones and first tries", () => {
    const small = { scoops: ["vanilla" as const], topping: "none" as const };
    const big = { scoops: ["vanilla" as const, "mango" as const, "mint" as const], topping: "sprinkles" as const };
    expect(reward(big, true, 0)).toBeGreaterThan(reward(small, true, 0));
    expect(reward(small, true, 0)).toBeGreaterThan(reward(small, false, 0));
    expect(reward(small, true, 3)).toBeGreaterThan(reward(small, true, 0));
    expect(lineLength(0)).toBe(4);
    expect(lineLength(20)).toBe(8);
  });
});
