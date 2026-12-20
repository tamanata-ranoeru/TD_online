import { element } from "./dom";

/** 鼓動の間隔(秒)。遠いときと、すぐそばのとき */
const SLOWEST = 1.2;
const FASTEST = 0.32;
/** 1 回の鼓動は「ドクン」と 2 回鳴る。その間(秒) */
const SECOND_THUMP = 0.14;

/**
 * 取り立て屋が近いほど速く強くなる心音と、画面の縁の脈打ち。
 * 方向は教えない(STYLE_GUIDE.md)。音が聞こえなくても、縁の脈打ちでわかる
 */
export function createHeartbeat(root: HTMLElement) {
  const edge = element("div", "hud-heartbeat", root);
  let audio: AudioContext | null = null;
  let isMuted = false;
  let untilBeat = 0;
  let pulse = 0;

  const thump = (context: AudioContext, at: number, volume: number): void => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.setValueAtTime(75, at);
    oscillator.frequency.exponentialRampToValueAtTime(38, at + 0.12);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.18);
  };

  return {
    /** 音は、利用者が画面かキーを押した後でないと鳴らせない */
    enableSound(): void {
      audio ??= new AudioContext();
      void audio.resume();
    },
    toggleSound(): void {
      isMuted = !isMuted;
    },
    /** 毎フレーム呼ぶ。level は 0(聞こえない)〜1(すぐそば) */
    update(level: number, elapsedSeconds: number): void {
      untilBeat -= elapsedSeconds;
      pulse = Math.max(0, pulse - elapsedSeconds * 3);
      if (level <= 0) untilBeat = 0;
      else if (untilBeat <= 0) {
        untilBeat = SLOWEST + (FASTEST - SLOWEST) * level;
        pulse = 1;
        if (audio !== null && !isMuted) {
          const volume = 0.15 + level * 0.75;
          thump(audio, audio.currentTime, volume);
          thump(audio, audio.currentTime + SECOND_THUMP, volume * 0.7);
        }
      }
      edge.style.opacity = String(pulse * (0.15 + level * 0.85));
    },
  };
}
