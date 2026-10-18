// CPU ライバルの速さ（3段階）。スタート画面で選ぶ。
// 値は AI の仮置き（2026-10-17）。おぐこうが画面で試してから決める。変えるときは、ここの wpm だけ直す。
// WPM の物差しは、自分の WPM と同じ（正しく打ったキーの数 ÷ 5 ÷ 分）。

/** 速さの種類 */
export type CpuSpeedId = "slow" | "normal" | "fast";

export interface CpuSpeed {
  readonly id: CpuSpeedId;
  /** 速さ（WPM） */
  readonly wpm: number;
}

/** 選べる速さ。画面には、この順に並べる */
export const CPU_SPEEDS: readonly CpuSpeed[] = [
  { id: "slow", wpm: 25 },
  { id: "normal", wpm: 45 },
  { id: "fast", wpm: 70 },
];

/** 最初に選ばれている速さ（まん中の「ふつう」） */
export const DEFAULT_CPU_SPEED: CpuSpeedId = "normal";

/** 速さの種類から WPM を引く。一覧に無いことは型で防いでいるが、万一のときは「ふつう」の値にする */
export function cpuWpmOf(id: CpuSpeedId): number {
  const found = CPU_SPEEDS.find((speed) => speed.id === id);
  return found?.wpm ?? 45;
}
