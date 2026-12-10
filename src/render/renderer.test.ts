import { describe, expect, it } from "vitest";
import { integerScale } from "./renderer";

describe("integerScale", () => {
  it("1920×1080 なら 4 倍", () => {
    expect(integerScale(1920, 1080)).toBe(4);
  });

  it("縦が足りないときは縦に合わせる", () => {
    expect(integerScale(1920, 600)).toBe(2);
  });

  it("基準より小さい画面でも 1 倍", () => {
    expect(integerScale(300, 200)).toBe(1);
  });
});
