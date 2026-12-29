// スタート画面で選ぶ CPU。固定の3段階（ゆっくり・ふつう・はやい）と、成長する CPU の4つ。
// 選んだものから、実際に走らせる動き方（CpuPace）と、記録に残す形（SessionCpu）を決める。
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

import type { SessionCpu } from "@/types/typing";
import type { CpuPace } from "./cpuRival";
import { cpuPaceOf, DEFAULT_CPU_SPEED, type CpuSpeedId } from "./cpuSpeed";
import type { GrowingCpu } from "./growingCpu";

/** 選べる CPU。固定の速さの種類か、成長する CPU */
export type CpuChoice = CpuSpeedId | "growing";

/**
 * ページを開いたときに選んでおく CPU は、いつも「成長する CPU」（2026-12-29）。
 * 前は、記録が3回たまるまで「ふつう」だった（2026-10-23 の決まり）。速さが合わない人は、最初の3試合が大差になっていた。
 * 記録が足りない間は、試合の最初の3語で強さを合わせる（calibration.ts）
 */
export const DEFAULT_CPU_CHOICE: CpuChoice = "growing";

/** 試合の最初の3語で CPU の速さを決める試合か。成長する CPU を選んでいて、記録からはまだ決められないとき */
export function needsCalibration(choice: CpuChoice, growing: GrowingCpu): boolean {
  return choice === "growing" && !growing.ready;
}

/**
 * 選んだ CPU の動き方。成長する CPU をまだ作れない（記録が3回より少ない）ときは、
 * まず「ふつう」の動き方を渡す。盤面が最初の3語で測って、本当の速さに置き換える（calibration.ts）。測れなかったときだけ、このまま走る
 */
export function paceForChoice(choice: CpuChoice, growing: GrowingCpu): CpuPace {
  if (choice !== "growing") {
    return cpuPaceOf(choice);
  }
  if (growing.ready) {
    return { wpm: growing.wpm, reactionMs: growing.reactionMs };
  }
  return cpuPaceOf(DEFAULT_CPU_SPEED);
}

/** 記録に残す「そのとき競走した CPU」。選んだものと、実際に走った動き方を残す */
export function sessionCpuFor(choice: CpuChoice, pace: CpuPace): SessionCpu {
  if (choice === "growing") {
    return { kind: "growing", wpm: pace.wpm, reactionMs: pace.reactionMs };
  }
  return { kind: "fixed", speed: choice, wpm: pace.wpm, reactionMs: pace.reactionMs };
}
