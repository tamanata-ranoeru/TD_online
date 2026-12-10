/**
 * シード付きの乱数(mulberry32)。
 * 整数の演算だけで作るので、どのブラウザでも同じ列になる。
 */
export type Rng = {
  /** 0 以上 1 未満の数 */
  next(): number;
  /** min 以上 max 未満の整数 */
  nextInt(min: number, max: number): number;
};

export function createRng(seed: number): Rng {
  let state = seed >>> 0;

  const nextUint32 = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };

  return {
    next: () => nextUint32() / 4294967296,
    nextInt: (min, max) => min + (nextUint32() % (max - min)),
  };
}
