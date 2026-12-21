import { describe, expect, it } from "vitest";
import { mulberry32 } from "~/games/towerdefense/art";
import { addBalloon, balloonHint, balloonReward, bunchMatches, makeBunch, MAX_BALLOONS, type Balloon } from "./balloons";
import { isPair, makeDeck, memoryReward, pairsFor } from "./memory";

describe("balloon bunch", () => {
  it("starts with one round balloon and works up to fancy shapes", () => {
    const r = mulberry32(3);
    for (let i = 0; i < 20; i++) {
      const first = makeBunch(0, r);
      expect(first.length).toBe(1);
      expect(first[0].shape).toBe("round");
    }
    const shapes = new Set<string>();
    for (let i = 0; i < 60; i++) for (const b of makeBunch(6, r)) shapes.add(b.shape);
    expect([...shapes].sort()).toEqual(["heart", "round", "star"]);
  });

  it("matches the same balloons in any order", () => {
    const want: Balloon[] = [
      { color: "red", shape: "heart" },
      { color: "blue", shape: "round" },
      { color: "red", shape: "heart" },
    ];
    expect(bunchMatches(want, [want[1], want[0], want[2]])).toBe(true);
    expect(bunchMatches(want, [want[0], want[1]])).toBe(false);
    expect(balloonHint(want, [want[0], want[1]])).toBe("I still need a red heart!");
    expect(balloonHint(want, [want[1]])).toBe("I still need 2 red hearts!");
    expect(balloonHint(want, [...want, { color: "green", shape: "star" }])).toBe("I didn't ask for a green star.");
  });

  it("caps the bunch and pays more for fancy ones", () => {
    let b: Balloon[] = [];
    for (let i = 0; i < 9; i++) b = addBalloon(b, { color: "yellow", shape: "round" });
    expect(b.length).toBe(MAX_BALLOONS);
    const plain: Balloon[] = [{ color: "red", shape: "round" }];
    const fancy: Balloon[] = [{ color: "red", shape: "star" }];
    expect(balloonReward(fancy, true, 0)).toBeGreaterThan(balloonReward(plain, true, 0));
    expect(balloonReward(plain, true, 0)).toBeGreaterThan(balloonReward(plain, false, 0));
  });
});

describe("lost & found", () => {
  it("deals each toy exactly twice", () => {
    const deck = makeDeck(5, mulberry32(9));
    expect(deck.length).toBe(10);
    const counts = new Map<string, number>();
    for (const c of deck) counts.set(c.toy.id, (counts.get(c.toy.id) ?? 0) + 1);
    expect([...counts.values()]).toEqual([2, 2, 2, 2, 2]);
    const [a] = deck;
    const twin = deck.find((c) => c !== a && c.toy.id === a.toy.id)!;
    expect(isPair(a, twin)).toBe(true);
    expect(isPair(a, a)).toBe(false);
  });

  it("grows gently and rewards careful finding", () => {
    expect(pairsFor(0)).toBe(4);
    expect(pairsFor(10)).toBe(6);
    expect(memoryReward(4, 0)).toBeGreaterThan(memoryReward(4, 10));
    expect(memoryReward(6, 0)).toBeGreaterThan(memoryReward(4, 0));
  });
});
