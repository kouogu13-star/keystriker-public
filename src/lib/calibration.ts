// 成長する CPU の強さが記録からまだ決められないとき、試合の最初の3語の打ち方で CPU の速さを決める（2026-12-29）。
// 前は、記録が3回たまるまで「ふつう」（45 WPM）と競っていた。18 WPM の人だと CPU が 27秒でゴールし、
// 残りの 49秒を1人で打つ試合が3回続いた。最初の試合から競り合いになるようにする。
// 測っている間は CPU を画面に出さない。決まったら、その速さで最初から走っていた位置に出すので、途中で跳ばない。

import type { CpuPace } from "./cpuRival";
import { msToTenths } from "./raceResult";
import { typingWpm } from "./sessionRecord";

/** 何語で測るか */
export const CALIBRATION_WORDS = 3;
/** 決める速さの範囲（WPM）。最初の3語で手が止まったときなどに、極端な速さにしない */
export const CALIBRATION_MIN_WPM = 5;
export const CALIBRATION_MAX_WPM = 200;
/** CPU の反応時間の上限（ミリ秒）。最初の試合は画面を見ていて出遅れやすいが、CPU まで長く止まっていると不自然なため */
export const CALIBRATION_MAX_REACTION_MS = 1000;

export interface CalibrationInput {
  /** 0 から、測り終えたキーまでのミリ秒 */
  readonly elapsedMs: number;
  /** 0 から、最初に押したキーまでのミリ秒 */
  readonly reactionMs: number;
  /** ここまでに正しく打ったキーの数 */
  readonly correctKeys: number;
  readonly firstKeyCorrect: boolean;
}

/** 測った打ち方から CPU の動き方を決める。測れなければ null（呼ぶ側は、前からの速さのまま走らせる） */
export function calibratedPace(input: CalibrationInput): CpuPace | null {
  const wpm = typingWpm({
    durationMs: input.elapsedMs,
    reactionMs: input.reactionMs,
    correctKeys: input.correctKeys,
    firstKeyCorrect: input.firstKeyCorrect,
  });
  if (wpm === null) {
    return null;
  }
  return {
    wpm: Math.min(CALIBRATION_MAX_WPM, Math.max(CALIBRATION_MIN_WPM, Math.round(wpm))),
    reactionMs: msToTenths(Math.min(CALIBRATION_MAX_REACTION_MS, input.reactionMs)) * 100,
  };
}
