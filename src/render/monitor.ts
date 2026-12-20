import { Container, Graphics } from "pixi.js";
import { CCTV } from "../data";
import { distance, hasLineOfSight, type Door, type World } from "../sim";
import { createCamera } from "./camera";
import type { Frame } from "./common";
import { drawPerspective } from "./perspective";

/** 監視カメラの画面の大きさ。古いテレビの 4:3 */
export const MONITOR = { width: 196, height: 147 };
/** 近い仲間が替わっても、これだけ差がつくまでは映す扉を替えない。ちらつかないように */
const SWITCH_MARGIN = 40;
const SCAN_LINE_SPACING = 3;

/** 扉に付いた監視カメラの映像。普段は仲間に一番近い扉を映す */
export function createMonitor() {
  const layer = new Container();
  const g = new Graphics();
  const glass = new Graphics();
  const mask = new Graphics()
    .rect(0, 0, MONITOR.width, MONITOR.height)
    .fill(0xffffff);
  g.mask = mask;
  layer.addChild(g, mask, glass);
  for (let y = 0; y < MONITOR.height; y += SCAN_LINE_SPACING) {
    glass.rect(0, y, MONITOR.width, 1);
  }
  glass
    .fill({ color: 0x000000, alpha: 0.22 })
    .rect(0, 0, MONITOR.width, MONITOR.height)
    .fill({ color: 0x3ddc84, alpha: 0.07 })
    .stroke({ color: 0x3ddc84, width: 1 });

  let watchedTile: number | null = null;
  let holdSeconds = 0;

  /** 扉から一番近い、外にいる仲間 */
  const nearestTo = (world: World, door: Door) =>
    world.players
      .filter((p) => p.status.kind === "outside")
      .sort((a, b) => distance(a, door) - distance(b, door))[0];
  const gapOf = (world: World, door: Door): number => {
    const mate = nearestTo(world, door);
    return mate === undefined ? Infinity : distance(mate, door);
  };

  return {
    layer,
    /** この扉をしばらく映す */
    watch(tile: number): void {
      watchedTile = tile;
      holdSeconds = CCTV.holdSeconds;
    },
    reset(): void {
      watchedTile = null;
      holdSeconds = 0;
    },
    /** 映している扉を返す。扉がなければ undefined */
    draw(frame: Frame): Door | undefined {
      const { world } = frame;
      holdSeconds -= frame.elapsedSeconds;
      let door = world.doors.find((d) => d.tile === watchedTile);
      if (door === undefined || holdSeconds <= 0) {
        const [best] = world.doors
          .map((d) => ({ door: d, gap: gapOf(world, d) }))
          .sort((a, b) => a.gap - b.gap);
        const current =
          door === undefined ? Infinity : gapOf(world, door) - SWITCH_MARGIN;
        if (best !== undefined && (door === undefined || best.gap < current)) {
          door = best.door;
        }
      }
      if (door === undefined) {
        g.clear().rect(0, 0, MONITOR.width, MONITOR.height).fill(0x000000);
        return undefined;
      }
      watchedTile = door.tile;

      // 仲間のいる側へ向ける。扉に逃げてくる姿が正面から映る
      const mate = nearestTo(world, door);
      const along = door.isEastWest
        ? { x: (mate?.x ?? 0) < door.x ? -1 : 1, y: 0 }
        : { x: 0, y: (mate?.y ?? 0) < door.y ? -1 : 1 };
      // 目は扉のマスの真ん中に置き、扉のマスの中の壁は切り取る。閉まった扉の内側から覗く形になる
      const edge = world.map.tileSize / 2 + 1;
      const from = { x: door.x + along.x * edge, y: door.y + along.y * edge };
      const camera = createCamera({
        eye: door,
        yaw: Math.atan2(along.y, along.x),
        height: CCTV.height,
        screen: { ...MONITOR, horizon: MONITOR.height * 0.22 },
        cutDepth: edge,
        clearDepth: edge,
      });
      drawPerspective(g, frame, {
        camera,
        from,
        range: CCTV.range,
        canSee: (at) =>
          distance(from, at) <= CCTV.range &&
          hasLineOfSight(world.map, from, at),
      });
      return door;
    },
  };
}
