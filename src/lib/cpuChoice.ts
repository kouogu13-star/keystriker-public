// スタート画面で選ぶ CPU。固定の3段階（ゆっくり・ふつう・はやい）と、成長する CPU の4つ。
// 選んだものから、実際に走らせる動き方（CpuPace）と、記録に残す形（SessionCpu）を決める。
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

import type { SessionCpu, SessionRecord } from "@/types/typing";
import type { CpuPace } from "./cpuRival";
import { cpuPaceOf, DEFAULT_CPU_SPEED, type CpuSpeedId } from "./cpuSpeed";
import { growingCpuFrom, type GrowingCpu } from "./growingCpu";

/** 選べる CPU。固定の速さの種類か、成長する CPU */
export type CpuChoice = CpuSpeedId | "growing";

/**
 * ページを開いたときに選んでおく CPU（おぐこう確定 2026-10-23）。
 * 使える記録が3回以上あって成長する CPU を作れるなら「成長する CPU」、まだなら「ふつう」。
 * 記録を読み込み中（null）のあいだは「ふつう」にしておく
 */
export function defaultCpuChoice(records: readonly SessionRecord[] | null): CpuChoice {
  if (records !== null && growingCpuFrom(records).ready) {
    return "growing";
  }
  return DEFAULT_CPU_SPEED;
}

/**
 * 選んだ CPU の動き方。成長する CPU をまだ作れない（記録が3回より少ない）ときは、
 * 「ふつう」の動き方で走らせる（おぐこう確定 2026-10-21）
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
