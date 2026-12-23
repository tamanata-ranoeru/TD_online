// 通信。docs/ARCHITECTURE.md の net と docs/NETWORK.md を参照。
// 試作の段階 1 では使わない。段階 2 で部屋の出入りと同期を足す
export type { Link } from "./link";
export {
  NO_FAULTS,
  createMemoryNetwork,
  withFaults,
  type Faults,
} from "./memory";
export type { WireMessage } from "./messages";
export { hostRoom, joinRoom, normalizeRoomCode, randomRoomCode } from "./peer";
