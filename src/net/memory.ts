import { createRng } from "../sim";
import type { Link } from "./link";
import type { WireMessage } from "./messages";

/** わざと悪くする通信の様子 */
export type Faults = {
  /** 片道の遅れ */
  latencyMs: number;
  /** 遅れのばらつき(0〜この値を足す) */
  jitterMs: number;
  /** 速い道で捨てる割合(0〜1)。確実な道は捨てない */
  fastLoss: number;
};

export const NO_FAULTS: Faults = { latencyMs: 0, jitterMs: 0, fastLoss: 0 };

type Handlers = {
  message: ((data: unknown) => void)[];
  close: (() => void)[];
};

/**
 * 遅れ・ばらつき・取りこぼしを入れて、どう届くかを決める。
 * 確実な道は送った順に届ける(前のものより早くは届かない)
 */
function createDelivery(faults: Faults, random: () => number) {
  let lastReliableAt = 0;
  return (now: number, channel: "fast" | "reliable"): number | null => {
    if (channel === "fast" && random() < faults.fastLoss) return null;
    const at = now + faults.latencyMs + random() * faults.jitterMs;
    if (channel === "fast") return at;
    lastReliableAt = Math.max(lastReliableAt, at);
    return lastReliableAt;
  };
}

/** 送ったデータを、回線を通ったのと同じく JSON にしてから戻す(参照を共有しない) */
const roundTrip = (message: WireMessage): unknown =>
  JSON.parse(JSON.stringify(message));

/**
 * テスト用の、メモリの中の回線。時計は手で進める(advance)。
 * 同じシードなら、遅れ・取りこぼしは毎回同じになる
 */
export function createMemoryNetwork(faults: Faults = NO_FAULTS, seed = 1) {
  const rng = createRng(seed);
  let now = 0;
  let order = 0;
  const queue: { at: number; order: number; deliver: () => void }[] = [];

  const endpoint = (
    handlers: Handlers,
    peer: () => Handlers,
    isOpen: { value: boolean },
  ): Link => {
    const delivery = createDelivery(faults, () => rng.next());
    return {
      send(message, channel) {
        if (!isOpen.value) return;
        const at = delivery(now, channel);
        if (at === null) return;
        const data = roundTrip(message);
        queue.push({
          at,
          order: order++,
          deliver: () => {
            if (!isOpen.value) return;
            for (const handler of peer().message) handler(data);
          },
        });
      },
      onMessage(handler) {
        handlers.message.push(handler);
      },
      onClose(handler) {
        handlers.close.push(handler);
      },
      close() {
        if (!isOpen.value) return;
        isOpen.value = false;
        for (const handler of [...handlers.close, ...peer().close]) handler();
      },
    };
  };

  return {
    /** つながった 2 つの端 */
    pair(): [Link, Link] {
      const a: Handlers = { message: [], close: [] };
      const b: Handlers = { message: [], close: [] };
      const isOpen = { value: true };
      return [endpoint(a, () => b, isOpen), endpoint(b, () => a, isOpen)];
    },

    /** 時計を進め、届く時刻になったものを届ける */
    advance(ms: number): void {
      now += ms;
      for (;;) {
        queue.sort((p, q) => p.at - q.at || p.order - q.order);
        const next = queue[0];
        if (next === undefined || next.at > now) return;
        queue.shift();
        next.deliver();
      }
    },

    now: (): number => now,
  };
}

/**
 * 本物の回線に、わざと遅れと取りこぼしを足す(確認用。?lag=150&loss=5)。
 * 遅れは送る側で setTimeout を使って作る
 */
export function withFaults(link: Link, faults: Faults): Link {
  // 確認用なので、乱数のシードは何でもよい
  const rng = createRng(0x5eed);
  const delivery = createDelivery(faults, () => rng.next());
  return {
    ...link,
    send(message, channel) {
      const now = performance.now();
      const at = delivery(now, channel);
      if (at === null) return;
      setTimeout(() => {
        link.send(message, channel);
      }, at - now);
    },
  };
}
