// 「はじめてのバトル」の決まり（2026-12-30）。
// 前は、初めて開いた人がそのままスタートを押すと、通常レースで成長する CPU と競い、
// このゲームの売りの攻撃とガードを一度も見ずに終わっていた。初見の人には、バトルへの入り口を先に出す。

import type { GameMode, SessionRecord } from "@/types/typing";
import type { CpuSpeedId } from "./cpuSpeed";

/**
 * はじめてのバトルの相手と種類。相手は固定の「ゆっくり」にする（2026-12-30 の仮の値）。
 * 成長する CPU は最初の3語で速さを測るので、測っている間は攻撃の効き目が分かりにくいため
 */
export const FIRST_BATTLE: { readonly mode: GameMode; readonly choice: CpuSpeedId } = { mode: "battle", choice: "slow" };

/**
 * 初めて遊ぶ人か。記録を読み込み中（records が null）は、まだ分からないので null を返す。
 * startedOnce は、ページを開いてから一度でも試合を始めたか。保存できないブラウザでは記録がずっと0件なので、
 * これも見ないと、遊んだ後に戻るたびに初めての人の画面が出てしまう
 */
export function isNewcomer(records: readonly SessionRecord[] | null, startedOnce: boolean): boolean | null {
  if (startedOnce) {
    return false;
  }
  return records === null ? null : records.length === 0;
}
