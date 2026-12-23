import { WEAPON_KINDS, type WeaponKind } from "../data";
import type { Rng } from "./rng";

/** 並びを混ぜた写しを返す(Fisher–Yates) */
export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = rng.nextInt(0, i + 1);
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

/** 山札を混ぜて、count 人分を引く。同じ武器が 2 人以上に配られることもある */
export function deal(
  deck: readonly WeaponKind[],
  count: number,
  rng: Rng,
): WeaponKind[] {
  if (deck.length < count) {
    throw new Error(
      `山札(${String(deck.length)} 枚)が人数(${String(count)} 人)より少ない`,
    );
  }
  return shuffled(deck, rng).slice(0, count);
}

/** 勝者に見せる、追加する武器の候補。種類が重ならないように選ぶ */
export function weaponCandidates(count: number, rng: Rng): WeaponKind[] {
  return shuffled(WEAPON_KINDS, rng).slice(0, count);
}
