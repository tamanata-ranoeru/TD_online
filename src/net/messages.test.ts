import { describe, expect, it } from "vitest";
import { parseMessage } from "./messages";

describe("受け取ったデータの確かめ", () => {
  it("壊れたデータは捨て、落ちない", () => {
    const garbage: unknown[] = [
      null,
      undefined,
      42,
      "pos",
      [],
      { t: "pos" },
      { t: "pos", id: "1", seq: 0, x: 0, y: 0, fx: 0, fy: 0 },
      { t: "pos", id: 1, seq: 0, x: Number.NaN, y: 0, fx: 0, fy: 0 },
      { t: "batch" },
      { t: "batch", items: "x" },
      { t: "unknown" },
    ];
    for (const data of garbage) {
      expect(() => parseMessage(data)).not.toThrow();
      expect(parseMessage(data)).toBeNull();
    }
  });

  it("まとめて届いたものは、壊れたものだけ捨てる", () => {
    const parsed = parseMessage({
      t: "batch",
      items: [
        { t: "ping", at: 1 },
        {
          t: "req",
          r: { kind: "grab", playerId: 1, target: { kind: "bomb" } },
        },
        {
          t: "req",
          r: { kind: "grab", playerId: 1, target: { kind: "rack", index: 0 } },
        },
        { t: "msg", m: { kind: "killed", ids: [1, "2"] } },
        { t: "msg", m: { kind: "killed", ids: [1, 2] } },
      ],
    });
    expect(parsed).toEqual({
      t: "batch",
      items: [
        { t: "ping", at: 1 },
        {
          t: "req",
          r: { kind: "grab", playerId: 1, target: { kind: "rack", index: 0 } },
        },
        { t: "msg", m: { kind: "killed", ids: [1, 2] } },
      ],
    });
  });

  it("位置は形が正しければそのまま通す", () => {
    const message = { t: "pos", id: 1, seq: 3, x: 1.5, y: 2, fx: 0, fy: -1 };
    expect(parseMessage(message)).toEqual(message);
  });
});
