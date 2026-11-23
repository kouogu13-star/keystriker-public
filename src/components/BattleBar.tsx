// BATTLE RACE の盤面に出す1段（2026-11-23）。左にコンボ（あと何語で攻撃か）、右にガード（CPU の加速攻撃の予告と結果）。
// ルールの判定は src/lib/battleRace.ts。ここは状態を文と形に直して並べるだけ。
// 色だけに頼らない: コンボは ●（たまった）と ○（まだ）の形、ガードは段階ごとの文と枠の形で伝える。
// 高さは文が変わっても同じにして、下のお題やかなの列が上下に動かないようにする。

import { COMBO_WORDS_PER_ATTACK, guardPhase, wordsToNextAttack, type BattleState, type GuardPhase } from "@/lib/battleRace";
import type { Messages } from "@/lib/messages";
import styles from "./BattleBar.module.css";

/**
 * コンボ攻撃が出た直後の表示。result は効いたかどうかと、その理由
 * （hit = CPU が止まった、capped = ひるみの上限で効かなかった、cpuFinished = CPU がもうゴールしていた）
 */
export interface AttackFlash {
  readonly id: number;
  readonly result: "hit" | "capped" | "cpuFinished";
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

function guardText(
  phase: GuardPhase,
  state: BattleState,
  cpuRushing: boolean,
  cpuFinished: boolean,
  rushApplied: boolean,
  m: Messages,
): string {
  // 結果が決まる前に CPU がゴールしていたら、加速攻撃はもう来ない。
  // ゴールした後にガードの語でミスしても、加速はしていないので「加速した」とは出さない（Claude Code のレビュー、2026-11-23）
  if (cpuFinished && (phase === "upcoming" || phase === "warning" || phase === "active")) {
    return m.guardCpuFinished;
  }
  if (phase === "failed" && !rushApplied) {
    return m.guardCpuFinished;
  }
  switch (phase) {
    case "none":
      return "";
    case "upcoming":
      return m.guardUpcoming(String((state.guardWord ?? 0) + 1));
    case "warning":
      return m.guardWarning;
    case "active":
      return m.guardActive;
    case "blocked":
      return m.guardBlocked;
    case "failed":
      return cpuRushing ? m.guardFailedRushing : m.guardFailed;
  }
}

export function BattleBar({ m, state, wordIndex, attackFlash, cpuRushing, cpuFinished, rushApplied }: BattleBarProps) {
  const remaining = wordsToNextAttack(state.combo);
  // たまったコンボの数（0〜2）。3つたまった瞬間に攻撃が出て、0 に戻る
  const filled = COMBO_WORDS_PER_ATTACK - remaining;
  const pips = Array.from({ length: COMBO_WORDS_PER_ATTACK }, (_, index) => index < filled);
  const phase = guardPhase(state, wordIndex);
  const guardClass = [styles.guard, styles[`guard_${phase}`], cpuFinished ? styles.guardQuiet : undefined]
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
            ? m.comboToAttack(String(remaining))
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
            {guardText(phase, state, cpuRushing, cpuFinished, rushApplied, m)}
          </span>
        </div>
      )}
    </div>
  );
}
