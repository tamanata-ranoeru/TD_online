import { UPGRADE_KINDS, type UpgradeKind } from "../data";
import type {
  Broadcast,
  GrabTarget,
  HeldRef,
  PlayerEconomy,
  Request,
} from "../sim";

/**
 * 回線を通るメッセージ(docs/NETWORK.md)。中身の多くは sim の出来事(Request・Broadcast)をそのまま包む。
 * 受け取ったものは parseMessage で形を確かめてから使う。壊れたものは捨てる(落ちないため。チート対策ではない)
 */

/** 部屋の中の 1 人 */
export type Member = { id: number; name: string };

/** 位置。速い道で秒間 20 回送る。seq は通し番号(古いものは捨てる) */
export type PositionMessage = {
  t: "pos";
  id: number;
  seq: number;
  x: number;
  y: number;
  fx: number;
  fy: number;
};

/** 確実な道で送るもの。1 フレームの中で出たものは batch にまとめる */
export type ReliableMessage =
  // 参加者 → ホスト
  | { t: "hello"; name: string }
  | { t: "req"; r: Request }
  | { t: "ping"; at: number }
  // ホスト → 参加者
  | { t: "welcome"; id: number }
  | { t: "lobby"; members: Member[] }
  | { t: "start"; seed: number; playerCount: number }
  | { t: "msg"; m: Broadcast }
  | { t: "pause"; isPaused: boolean }
  | { t: "pong"; at: number };

export type WireMessage =
  PositionMessage | { t: "batch"; items: ReliableMessage[] };

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const isInt = (v: unknown): v is number => Number.isInteger(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const isUpgrade = (v: unknown): v is UpgradeKind =>
  UPGRADE_KINDS.some((kind) => kind === v);

function isHeldRef(v: unknown): v is HeldRef {
  return (
    isObject(v) &&
    (v.kind === "bomb" || v.kind === "enemy" || v.kind === "player") &&
    isInt(v.id)
  );
}

function isGrabTarget(v: unknown): v is GrabTarget {
  if (isHeldRef(v)) return true;
  return isObject(v) && v.kind === "rack" && isInt(v.index);
}

function isThrowInfo(v: Json): boolean {
  return (
    isInt(v.playerId) &&
    isHeldRef(v.item) &&
    isNum(v.fromX) &&
    isNum(v.fromY) &&
    isNum(v.dirX) &&
    isNum(v.dirY) &&
    isNum(v.distance)
  );
}

function isHitInfo(v: Json): boolean {
  return (
    isInt(v.playerId) &&
    isNum(v.x) &&
    isNum(v.y) &&
    (v.stop === null || isHeldRef(v.stop))
  );
}

export function isRequest(v: unknown): v is Request {
  if (!isObject(v) || !isInt(v.playerId)) return false;
  switch (v.kind) {
    case "grab":
      return isGrabTarget(v.target);
    case "throw":
      return isThrowInfo(v);
    case "hit":
      return isHitInfo(v);
    case "coin":
      return isInt(v.coinId) && isNum(v.value);
    case "escape":
    case "reroll":
    case "ready":
      return true;
    case "buy":
      return isInt(v.index);
    default:
      return false;
  }
}

function isLevels(v: unknown): boolean {
  return isObject(v) && UPGRADE_KINDS.every((kind) => isInt(v[kind]));
}

function isEconomy(v: unknown): v is PlayerEconomy {
  return (
    isObject(v) &&
    isInt(v.id) &&
    isNum(v.money) &&
    isLevels(v.levels) &&
    Array.isArray(v.candidates) &&
    v.candidates.every((c) => c === null || isUpgrade(c)) &&
    isBool(v.isReady)
  );
}

export function isBroadcast(v: unknown): v is Broadcast {
  if (!isObject(v)) return false;
  switch (v.kind) {
    case "grabbed":
      return (
        isInt(v.holderId) &&
        isHeldRef(v.item) &&
        (v.rackIndex === null || isInt(v.rackIndex))
      );
    case "grabDenied":
    case "escaped":
      return isInt(v.playerId);
    case "thrown":
      return isThrowInfo(v);
    case "hit":
      return isHitInfo(v);
    case "killed":
      return Array.isArray(v.ids) && v.ids.every(isInt);
    case "coinTaken":
      return isInt(v.coinId);
    case "baseHp":
      return isNum(v.hp);
    case "economy":
      return Array.isArray(v.players) && v.players.every(isEconomy);
    case "waveStart":
      return isInt(v.index);
    case "shopStart":
      return isInt(v.nextWave);
    case "result":
      return isBool(v.isWon);
    default:
      return false;
  }
}

function isMember(v: unknown): v is Member {
  return isObject(v) && isInt(v.id) && isStr(v.name);
}

function parseReliable(v: unknown): ReliableMessage | null {
  if (!isObject(v)) return null;
  switch (v.t) {
    case "hello":
      return isStr(v.name) ? { t: "hello", name: v.name.slice(0, 20) } : null;
    case "req":
      return isRequest(v.r) ? { t: "req", r: v.r } : null;
    case "ping":
      return isNum(v.at) ? { t: "ping", at: v.at } : null;
    case "pong":
      return isNum(v.at) ? { t: "pong", at: v.at } : null;
    case "welcome":
      return isInt(v.id) ? { t: "welcome", id: v.id } : null;
    case "lobby":
      return Array.isArray(v.members) && v.members.every(isMember)
        ? { t: "lobby", members: v.members }
        : null;
    case "start":
      return isInt(v.seed) && isInt(v.playerCount)
        ? { t: "start", seed: v.seed, playerCount: v.playerCount }
        : null;
    case "msg":
      return isBroadcast(v.m) ? { t: "msg", m: v.m } : null;
    case "pause":
      return isBool(v.isPaused) ? { t: "pause", isPaused: v.isPaused } : null;
    default:
      return null;
  }
}

/** 受け取ったデータの形を確かめる。壊れていれば null。batch の中の壊れたものだけ捨てる */
export function parseMessage(data: unknown): WireMessage | null {
  if (!isObject(data)) return null;
  if (data.t === "pos") {
    const { id, seq, x, y, fx, fy } = data;
    if (
      isInt(id) &&
      isInt(seq) &&
      isNum(x) &&
      isNum(y) &&
      isNum(fx) &&
      isNum(fy)
    ) {
      return { t: "pos", id, seq, x, y, fx, fy };
    }
    return null;
  }
  if (data.t === "batch" && Array.isArray(data.items)) {
    const items = data.items.flatMap((item) => {
      const parsed = parseReliable(item);
      return parsed === null ? [] : [parsed];
    });
    return { t: "batch", items };
  }
  return null;
}
