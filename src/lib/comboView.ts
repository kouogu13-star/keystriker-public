// BATTLE RACE のコンボ欄の見せ方（文と、1語の中のミスの印）。画面に依存しない関数にして、単体テストで確かめる。
// 文は、語が変わるときと攻撃が出たときだけ変える（1語の間に何度も変わると、読み上げも何度も読むため）。
// 1語の中のミスの状態は、文ではなく枠の形と印（! ×）で見せる。

import { COMBO_MISSES_ALLOWED, wordsToNextAttack, type BattleState } from "./battleRace";
import type { Messages } from "./messages";

/**
 * コンボの文（攻撃が出た直後以外）。語を打ち始めたときのコンボから作るので、1語の間は変わらない
 */
export function comboSentence(state: BattleState, m: Messages): string {
  return m.comboToAttack(String(wordsToNextAttack(state.wordStartCombo)));
}

/** 1語の中のコンボの状態。ok = ミス 0 回、lastChance = あと1回ミスすると外れる、broken = この語はもう数えない */
export type ComboWordState = "ok" | "lastChance" | "broken";

export function comboWordState(state: BattleState): ComboWordState {
  if (!state.wordClean) {
    return "broken";
  }
  return state.wordMisses >= COMBO_MISSES_ALLOWED ? "lastChance" : "ok";
}

/** 状態ごとの印（見た目の目印。読み上げはしない） */
export const COMBO_MARK: Record<ComboWordState, string> = { ok: "", lastChance: "!", broken: "×" };
