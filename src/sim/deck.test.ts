import { describe, expect, it } from "vitest";
import { deal, weaponCandidates } from "./deck";
import { createRng } from "./rng";

describe("deal", () => {
  it("人数分を山札から引く", () => {
    const deck = ["sword", "spear", "shamoji"] as const;
    const hand = deal(deck, 2, createRng(1));
    expect(hand).toHaveLength(2);
    for (const weapon of hand) expect(deck).toContain(weapon);
  });

  it("同じ武器が 2 人以上に配られることもある", () => {
    const hand = deal(["shamoji", "shamoji", "shamoji"], 3, createRng(1));
    expect(hand).toEqual(["shamoji", "shamoji", "shamoji"]);
  });

  it("山札が人数より少なければ止める", () => {
    expect(() => deal(["sword"], 2, createRng(1))).toThrow();
  });
});

describe("weaponCandidates", () => {
  it("種類が重ならない候補を出す", () => {
    const candidates = weaponCandidates(3, createRng(5));
    expect(new Set(candidates).size).toBe(3);
  });
});
