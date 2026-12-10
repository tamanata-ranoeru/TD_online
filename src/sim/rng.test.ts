import { describe, expect, it } from "vitest";
import { createRng } from "./rng";

const take = (count: number, draw: () => number): number[] =>
  Array.from({ length: count }, draw);

describe("createRng", () => {
  it("同じシードからは同じ列が出る", () => {
    const a = createRng(42);
    const b = createRng(42);
    expect(take(100, () => a.next())).toEqual(take(100, () => b.next()));
  });

  it("違うシードからは違う列が出る", () => {
    const a = createRng(1);
    const b = createRng(2);
    expect(take(10, () => a.next())).not.toEqual(take(10, () => b.next()));
  });

  it("next は 0 以上 1 未満", () => {
    const rng = createRng(7);
    for (const value of take(10_000, () => rng.next())) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("nextInt は min 以上 max 未満で、範囲の値をすべて出す", () => {
    const rng = createRng(7);
    const seen = new Set(take(1_000, () => rng.nextInt(3, 8)));
    expect([...seen].sort()).toEqual([3, 4, 5, 6, 7]);
  });

  it("列の値が変わっていない(ブラウザ・版をまたいで同じであることの確認)", () => {
    const rng = createRng(12345);
    expect(take(3, () => rng.nextInt(0, 1_000_000))).toMatchSnapshot();
  });
});
