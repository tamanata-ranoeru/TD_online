/** 赤・青・黄・緑。ui の呼び名と同じ並び */
const PLAYER_COLORS = [0xff5a5a, 0x5aa9ff, 0xffd84a, 0x6be36b];
export const colorOf = (id: number): number => PLAYER_COLORS[id] ?? 0xffffff;

export const FLOOR = 0x1c2433;
export const WALL = 0x46536e;
export const DUST = 0xcbbf9f;
export const TOWER = 0xe8dcc0;
export const ENEMY = 0xb58ae6;
/** 敵に倒された瞬間 */
export const HURT = 0xff3030;
export const FLAME = 0xffa63d;
export const FLAME_CORE = 0xfff1b8;
