// BATTLE RACE の盤面に出す1段（2026-11-23）。左にコンボ（あと何語で攻撃か）、右にガード（CPU の加速攻撃の予告と結果）。
// ルールの判定は src/lib/battleRace.ts。ここは状態を文と形に直して並べるだけ。
// 色だけに頼らない: コンボは ●（たまった）と ○（まだ）の形、ガードは段階ごとの文と枠の形で伝える。
// 高さは文が変わっても同じにして、下のお題やかなの列が上下に動かないようにする。

import {
  COMBO_MISSES_ALLOWED,
  COMBO_WORDS_PER_ATTACK,
  guardPhase,
  guardView,
  wordsToNextAttack,
  type AttackResult,
  type BattleState,
  type GuardView,
} from "@/lib/battleRace";
import type { Messages } from "@/lib/messages";
import styles from "./BattleBar.module.css";

/** コンボ攻撃が出た直後の表示。result は効いたかどうかと、その理由（battleRace.ts の attackResult） */
export interface AttackFlash {
  readonly id: number;
  readonly result: AttackResult;
}

interface BattleBarProps {
  readonly m: Messages;
  readonly state: BattleState;
  /** いま打っている語（0 始まり） */
  readonly wordIndex: number;
  /** コンボ攻撃が出た直後なら、その表示。しばらくしたら null に戻る */
  readonly attackFlash: AttackFlash | null;
  /** CPU がいま加速しているか */
  readonly cpuRushing: boolean;
  /** CPU がもうゴールしたか */
  readonly cpuFinished: boolean;
  /** ガードに失敗して、実際に CPU が加速したか（CPU がゴールした後の失敗では加速しない） */
  readonly rushApplied: boolean;
}

/** ガードの文の種類（battleRace.ts の guardView）を、文言に直す。switch で全部書くので、種類を足して書き忘れると型エラーになる */
function guardText(view: GuardView, state: BattleState, m: Messages): string {
  switch (view) {
    case "none":
      return "";
    case "upcoming":
      return m.guardUpcoming(String((state.guardWord ?? 0) + 1));
    case "warning":
      return m.guardWarning;
    case "active":
      return m.guardActive;
    case "activeLastChance":
      return m.guardActiveLastChance;
    case "blocked":
      return m.guardBlocked;
    case "failedRushing":
      return m.guardFailedRushing;
    case "failed":
      return m.guardFailed;
    case "cpuFinished":
      return m.guardCpuFinished;
  }
}

export function BattleBar({ m, state, wordIndex, attackFlash, cpuRushing, cpuFinished, rushApplied }: BattleBarProps) {
  const remaining = wordsToNextAttack(state.combo);
  // たまったコンボの数（0〜2）。3つたまった瞬間に攻撃が出て、0 に戻る
  const filled = COMBO_WORDS_PER_ATTACK - remaining;
  const pips = Array.from({ length: COMBO_WORDS_PER_ATTACK }, (_, index) => index < filled);
  const phase = guardPhase(state, wordIndex);
  const view = guardView(phase, { guardMisses: state.guardMisses, cpuFinished, rushApplied, cpuRushing });
  const guardClass = [
    styles.guard,
    styles[`guard_${phase}`],
    // ガードの語で1回ミスして、もうミスできないとき（枠を橙の実線にして、文でも伝える）
    view === "activeLastChance" ? styles.guardLastChance : undefined,
    cpuFinished ? styles.guardQuiet : undefined,
  ]
    .filter((name): name is string => name !== undefined)
    .join(" ");

  return (
    <div className={styles.bar}>
      <div className={attackFlash === null ? styles.combo : `${styles.combo} ${styles.comboFlash}`}>
        <span className={styles.label}>{m.labelCombo}</span>
        {/* ● と ○ は見た目の目印。読み上げでは、横の文（あと ◯ 語）で伝える */}
        <span className={styles.pips} aria-hidden="true">
          {pips.map((on, index) => (
            <span key={index} className={on ? styles.pipOn : styles.pipOff}>
              {on ? "●" : "○"}
            </span>
          ))}
        </span>
        {/* 攻撃が出たときは、key を変えて文を作り直し、小さな動きを毎回やり直す */}
        <span key={attackFlash === null ? "combo" : `attack-${attackFlash.id}`} className={styles.comboText} aria-live="polite">
          {attackFlash === null
            ? state.wordClean && state.wordMisses >= COMBO_MISSES_ALLOWED
              ? m.comboLastChance(String(remaining))
              : m.comboToAttack(String(remaining))
            : attackFlash.result === "hit"
              ? m.comboAttack
              : attackFlash.result === "capped"
                ? m.comboAttackCapped
                : m.comboAttackCpuFinished}
        </span>
      </div>
      {phase === "none" ? null : (
        <div className={guardClass}>
          <span className={styles.label}>{m.labelGuard}</span>
          <span className={styles.guardText} aria-live="polite">
            {guardText(view, state, m)}
          </span>
        </div>
      )}
    </div>
  );
}
