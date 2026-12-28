// 通信。docs/ARCHITECTURE.md の net と docs/NETWORK.md を参照。
// 今の試作では使わない。オンラインにするときに部屋の出入りと同期を足す
export type { Link } from "./link";
export {
  NO_FAULTS,
  createMemoryNetwork,
  withFaults,
  type Faults,
} from "./memory";
export type { WireMessage } from "./messages";
export { hostRoom, joinRoom, normalizeRoomCode, randomRoomCode } from "./peer";
