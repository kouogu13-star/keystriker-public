// 成長する CPU の強さが記録からまだ決められないとき、試合の最初の3語の打ち方で CPU の速さを決める（2026-12-29）。
// 前は、記録が3回たまるまで「ふつう」（45 WPM）と競っていた。18 WPM の人だと CPU が 27秒でゴールし、
// 残りの 49秒を1人で打つ試合が3回続いた。最初の試合から競り合いになるようにする。
// 測っている間は CPU を画面に出さない。決まったら、その速さで最初から走っていた位置に出すので、途中で跳ばない。

import type { CpuPace } from "./cpuRival";
import { median } from "./growingCpu";
import { msToTenths } from "./raceResult";
import { typingWpm } from "./sessionRecord";

/** 何語で測るか */
export const CALIBRATION_WORDS = 3;
/** 決める速さの範囲（WPM）。最初の3語で手が止まったときなどに、極端な速さにしない */
export const CALIBRATION_MIN_WPM = 1;
export const CALIBRATION_MAX_WPM = 200;
/** 手が止まったとみなす間（ミリ秒）と、ふだんの間の何倍からか。両方を超えたら止まったとみなす */
export const PAUSE_MIN_MS = 2000;
export const PAUSE_MEDIAN_TIMES = 5;

/**
 * 手が止まっていた時間の合計（説明を読んでいた、タブを離れた、など）。ふだんの間（中央値）を超えた分だけを数える。
 * 打つ速さに含めると、10秒止まっただけで CPU が半分以下の速さになり、大差の勝ちになっていた（2026-12-29 のレビュー）
 * @param intervalsMs 前のキーからの間（ミリ秒）。最初の1打は含めない
 */
export function pausedMs(intervalsMs: readonly number[]): number {
  const usual = median(intervalsMs);
  if (usual === null) {
    return 0;
  }
  const limit = Math.max(PAUSE_MIN_MS, usual * PAUSE_MEDIAN_TIMES);
  return intervalsMs.reduce((sum, interval) => (interval > limit ? sum + (interval - usual) : sum), 0);
}

export interface CalibrationInput {
  /** 0 から、測り終えたキーまでのミリ秒 */
  readonly elapsedMs: number;
  /** 0 から、最初に押したキーまでのミリ秒 */
  readonly reactionMs: number;
  /** ここまでに正しく打ったキーの数 */
  readonly correctKeys: number;
  readonly firstKeyCorrect: boolean;
  /** 手が止まっていた時間（pausedMs） */
  readonly pausedMs: number;
}

/**
 * 測った打ち方から CPU の動き方を決める。測れなければ null（呼ぶ側は、前からの速さのまま走らせる）。
 * 自分の出遅れと、手が止まっていた時間は、CPU も同じだけ出遅れたことにする。
 * 測っている間は CPU を画面に出していないので、CPU が止まって見えることは無い。
 * 前は CPU の出遅れを1秒までにしていて、10秒出遅れた人は9秒差で負けていた（2026-12-29 のレビュー）
 */
export function calibratedPace(input: CalibrationInput): CpuPace | null {
  const wpm = typingWpm({
    durationMs: input.elapsedMs - input.pausedMs,
    reactionMs: input.reactionMs,
    correctKeys: input.correctKeys,
    firstKeyCorrect: input.firstKeyCorrect,
  });
  if (wpm === null) {
    return null;
  }
  return {
    wpm: Math.min(CALIBRATION_MAX_WPM, Math.max(CALIBRATION_MIN_WPM, Math.round(wpm))),
    reactionMs: msToTenths(input.reactionMs + input.pausedMs) * 100,
  };
}
