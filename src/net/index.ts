// 通信。docs/ARCHITECTURE.md の net と docs/NETWORK.md を参照
export type { Link } from "./link";
export {
  NO_FAULTS,
  createMemoryNetwork,
  withFaults,
  type Faults,
} from "./memory";
export { parseMessage, type Member } from "./messages";
export { hostRoom, joinRoom, normalizeRoomCode, randomRoomCode } from "./peer";
export {
  HOST_ID,
  MAX_PLAYERS,
  createClientSession,
  createHostSession,
  type ClientSession,
  type HostSession,
  type SessionHandlers,
} from "./session";
