// CPU ライバルの速さ（3段階）。スタート画面で選ぶ。
// 値は AI の仮置き（2026-10-17）。おぐこうが画面で試してから決める。変えるときは、ここの wpm だけ直す。
// CPU の反応時間（CPU_REACTION_MS）も、ここで決める。

import type { CpuPace } from "./cpuRival";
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

/**
 * 固定の速さの CPU の反応時間（ミリ秒）。カウントダウンの 0 から、この時間がたったときに1キー目を押す。
 * 人間は「スタート！」を見てから打ち始めるまでに 0.3〜0.5秒ほどかかるので、CPU にも同じくらいの遅れを持たせる。
 * CPU のタイムには、この遅れも含める。値は仮置き（2026-10-19）。速さの値と一緒に、おぐこうが遊んでから決める
 */
export const CPU_REACTION_MS = 400;

/**
 * 弱点（苦手キーを含むかな）を正しく打ったときに、CPU が止まる時間（ミリ秒）。
 * C2「苦手キーが敵の弱点」。値は仮置き（2026-10-26、おぐこう案）。変えるときは、ここだけ直す
 */
export const WEAK_POINT_STUN_MS = 200;

/** 最初に選ばれている速さ（まん中の「ふつう」） */
export const DEFAULT_CPU_SPEED: CpuSpeedId = "normal";

/** 速さの種類から WPM を引く。一覧に無いことは型で防いでいるが、万一のときは「ふつう」の値にする */
export function cpuWpmOf(id: CpuSpeedId): number {
  const found = CPU_SPEEDS.find((speed) => speed.id === id);
  return found?.wpm ?? 45;
}

/** 固定の速さの CPU の動き方。反応時間（CPU_REACTION_MS）に1キー目を押し、その後はその速さで進む */
export function cpuPaceOf(id: CpuSpeedId): CpuPace {
  return { wpm: cpuWpmOf(id), reactionMs: CPU_REACTION_MS };
}
