import { explode, killEnemy } from "./explosions";
import { forceTelegraph } from "./life";
import {
  applyEscape,
  applyGrab,
  applyThrow,
  canGrab,
  findHeld,
} from "./throwing";
import type {
  Broadcast,
  HitInfo,
  PlayerEconomy,
  Request,
  ThrowInfo,
} from "./sync";
import type { Player, World } from "./types";
import {
  buyUpgrade,
  enterShop,
  rerollUpgrades,
  setReady,
  startWave,
} from "./waves";

/**
 * 誰が何を決めるか(docs/ARCHITECTURE.md)を、sim の中で振り分ける。
 * 自分の機体のことは submit で出す。1 人用とホストはその場で決め、参加者はホストに頼む
 */

/** この画面で操作している機体か(当たったか・お金を拾ったかは、その機体の画面が決める) */
export function isLocal(world: World, playerId: number): boolean {
  return world.localIds.includes(playerId);
}

/** ホストが決めるものを、この画面で決めるか(1 人用とホスト) */
export function isAuthority(world: World): boolean {
  return world.role !== "client";
}

export function findPlayer(world: World, id: number): Player | undefined {
  return world.players.find((player) => player.id === id);
}

/** 全員に配る。1 人用では配る相手がいないので何もしない */
export function broadcast(world: World, message: Broadcast): void {
  if (world.role === "host") world.outbox.push({ to: "all", message });
}

function reply(world: World, playerId: number, message: Broadcast): void {
  if (world.role !== "host" || isLocal(world, playerId)) return;
  world.outbox.push({ to: "one", playerId, message });
}

/** 自分の機体のことを出す。参加者はホストへ送り、1 人用とホストはその場で決める */
export function submit(world: World, request: Request): void {
  if (world.role === "client") {
    world.outbox.push({ to: "host", request });
    return;
  }
  handleRequest(world, request);
}

export function economy(world: World): PlayerEconomy[] {
  return world.players.map((player) => ({
    id: player.id,
    money: player.money,
    levels: { ...player.levels },
    candidates: [...player.candidates],
    isReady: player.isReady,
  }));
}

/**
 * ホスト(と 1 人用)が、頼まれたことを確かめて決め、結果を配る。
 * 自分の画面で起きたこと(当たった・投げた・お金を拾った)は、頼んだ人の画面ではもう起きているので、
 * その人以外の分だけ反映する
 */
export function handleRequest(world: World, request: Request): void {
  if (!isAuthority(world)) return;
  const fromRemote = !isLocal(world, request.playerId);
  switch (request.kind) {
    case "grab": {
      if (!canGrab(world, request.playerId, request.target)) {
        reply(world, request.playerId, {
          kind: "grabDenied",
          playerId: request.playerId,
        });
        return;
      }
      const granted = applyGrab(world, request.playerId, request.target);
      if (granted !== null) broadcast(world, { kind: "grabbed", ...granted });
      return;
    }
    case "throw": {
      const info = throwInfoOf(request);
      if (fromRemote) {
        const holder = findPlayer(world, info.playerId);
        const held = holder?.held;
        // 先に抜け出されていたら投げられない(先着順)
        if (held?.kind !== info.item.kind || held.id !== info.item.id) return;
        applyThrow(world, info);
      }
      broadcast(world, { kind: "thrown", ...info });
      return;
    }
    case "hit": {
      if (fromRemote) applyHit(world, request);
      broadcast(world, { ...request, kind: "hit" });
      return;
    }
    case "coin": {
      const player = findPlayer(world, request.playerId);
      if (player === undefined) return;
      const index = world.coins.findIndex((c) => c.id === request.coinId);
      if (index !== -1) world.coins.splice(index, 1);
      // 2 人が同じお金を拾っても、両方に足す(rules.md)
      player.money += request.value;
      broadcast(world, { kind: "coinTaken", coinId: request.coinId });
      broadcast(world, { kind: "economy", players: economy(world) });
      return;
    }
    case "escape": {
      if (applyEscape(world, request.playerId)) {
        broadcast(world, { kind: "escaped", playerId: request.playerId });
      }
      return;
    }
    case "buy": {
      const hp = world.base.hp;
      if (buyUpgrade(world, request.playerId, request.index)) {
        broadcast(world, { kind: "economy", players: economy(world) });
        if (world.base.hp !== hp) {
          broadcast(world, { kind: "baseHp", hp: world.base.hp });
        }
      }
      return;
    }
    case "reroll": {
      if (rerollUpgrades(world, request.playerId)) {
        broadcast(world, { kind: "economy", players: economy(world) });
      }
      return;
    }
    case "ready": {
      setReady(world, request.playerId);
      broadcast(world, { kind: "economy", players: economy(world) });
      return;
    }
  }
}

function throwInfoOf(source: ThrowInfo): ThrowInfo {
  return {
    playerId: source.playerId,
    item: source.item,
    fromX: source.fromX,
    fromY: source.fromY,
    dirX: source.dirX,
    dirY: source.dirY,
    distance: source.distance,
  };
}

/** 他の人が当たった。報告された位置で予兆を始め、止まった物も止める */
function applyHit(world: World, hit: HitInfo): void {
  const player = findPlayer(world, hit.playerId);
  if (player === undefined) return;
  if (!isLocal(world, player.id) && player.carry.kind === "free") {
    player.x = hit.x;
    player.y = hit.y;
  }
  forceTelegraph(world, player);
  if (hit.stop === null) return;
  const body = findHeld(world, hit.stop);
  if (body?.carry.kind !== "flying") return;
  body.carry = { kind: "free" };
  Object.assign(body, { x: hit.x, y: hit.y, z: 0 });
  if ("ownerId" in body) body.fuseLeft = world.config.player.telegraphTicks;
  if ("life" in body) forceTelegraph(world, body);
}

/** 参加者が、ホストから届いたものを自分の世界に反映する */
export function applyBroadcast(world: World, message: Broadcast): void {
  if (isAuthority(world)) return;
  switch (message.kind) {
    case "grabbed": {
      const holder = findPlayer(world, message.holderId);
      const target =
        message.rackIndex === null
          ? message.item
          : ({ kind: "rack", index: message.rackIndex } as const);
      applyGrab(world, message.holderId, target, message.item.id);
      if (holder !== undefined) holder.isGrabPending = false;
      return;
    }
    case "grabDenied": {
      const player = findPlayer(world, message.playerId);
      if (player !== undefined) {
        player.isGrabPending = false;
        player.throwWhenGrabbed = false;
      }
      return;
    }
    case "thrown": {
      // 自分が投げたものは、もう自分の画面で飛んでいる
      if (isLocal(world, message.playerId)) return;
      const info = throwInfoOf(message);
      applyThrow(world, info);
      return;
    }
    case "hit": {
      if (isLocal(world, message.playerId)) return;
      applyHit(world, message);
      return;
    }
    case "escaped": {
      applyEscape(world, message.playerId);
      return;
    }
    case "killed": {
      // ずれの直し方: ホストの画面で倒れた敵が、自分の画面でまだ生きていたら倒す
      for (const id of message.ids) {
        const enemy = world.enemies.find((e) => e.id === id);
        if (enemy === undefined) continue;
        const blast = killEnemy(world, enemy);
        if (blast !== null) explode(world, blast);
      }
      return;
    }
    case "coinTaken": {
      const index = world.coins.findIndex((c) => c.id === message.coinId);
      if (index !== -1) world.coins.splice(index, 1);
      return;
    }
    case "baseHp": {
      world.base.hp = message.hp;
      return;
    }
    case "economy": {
      for (const state of message.players) {
        const player = findPlayer(world, state.id);
        if (player === undefined) continue;
        player.money = state.money;
        player.levels = { ...state.levels };
        player.candidates = [...state.candidates];
        player.isReady = state.isReady;
      }
      return;
    }
    case "waveStart": {
      startWave(world, message.index);
      return;
    }
    case "shopStart": {
      enterShop(world, message.nextWave);
      return;
    }
    case "result": {
      world.phase = { kind: message.isWon ? "won" : "lost" };
      return;
    }
  }
}

/**
 * 他の人の機体の位置(速い道で届く)。つかまれている・飛んでいる間は、自分の画面の計算を使う
 */
export function setRemotePosition(
  world: World,
  playerId: number,
  state: { x: number; y: number; facingX: number; facingY: number },
): void {
  if (isLocal(world, playerId)) return;
  const player = findPlayer(world, playerId);
  if (player?.carry.kind !== "free") return;
  if (player.life.kind === "dead") return;
  player.x = state.x;
  player.y = state.y;
  player.facingX = state.facingX;
  player.facingY = state.facingY;
}
