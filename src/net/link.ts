import type { WireMessage } from "./messages";

/**
 * 1 人の相手とのつながり(docs/TESTING.md の Transport)。送る・受け取るだけ。
 * 本番は PeerJS(peer.ts)、テストはメモリの中でつなぐ偽物(memory.ts)
 */
export type Link = {
  /** fast: 速い道(届かないこともある、順番も入れ替わる)、reliable: 確実な道 */
  send(message: WireMessage, channel: "fast" | "reliable"): void;
  /** 受け取ったデータ。形はまだ確かめていない */
  onMessage(handler: (data: unknown) => void): void;
  onClose(handler: () => void): void;
  close(): void;
};
