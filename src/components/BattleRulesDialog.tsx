"use client";

// BATTLE RACE のルールの窓（2026-12-20）。初めて BATTLE RACE を選んだときと、スタート画面の「ルール」ボタンで開く。
// おぐこうが遊んで「どうやって攻撃されているのかが分からない」。スタート画面のカードの一言だけでは伝わらなかったので、
// 攻撃する・攻撃される・守る、の3つに分けて短く出す。
// ブラウザ標準の dialog を showModal で開く。後ろの画面は触れなくなり、フォーカスは窓の中のボタンに移る。
// Enter でボタンを押して閉じる。Esc でも閉じる（ブラウザ標準の動き）。閉じるとフォーカスは開く前の場所に戻る

import { useEffect, useRef } from "react";
import type { Messages } from "@/lib/messages";
import buttonStyles from "./GameButton.module.css";
import frameStyles from "./Frame.module.css";
import styles from "./BattleRulesDialog.module.css";

interface BattleRulesDialogProps {
  readonly m: Messages;
  readonly open: boolean;
  /** 閉じたときに呼ぶ（ボタンでも Esc でも） */
  readonly onClose: () => void;
}

export function BattleRulesDialog({ m, open, onClose }: BattleRulesDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  // open に合わせて開け閉めする。dialog の開け閉めは React の属性ではなく、showModal と close で行う
  // （open 属性で開くと、後ろの画面を触れなくする動きと Esc で閉じる動きが付かないため）
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const rules = [
    { name: m.battleRulesAttackName, text: m.battleRulesAttack },
    { name: m.battleRulesRushName, text: m.battleRulesRush },
    { name: m.battleRulesGuardName, text: m.battleRulesGuard },
  ];

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="battle-rules-title" onClose={onClose}>
      <div className={`${frameStyles.frame} ${styles.panel}`}>
        <h2 id="battle-rules-title" className={styles.title}>
          {m.battleRulesTitle}
        </h2>
        <dl className={styles.rules}>
          {rules.map((rule) => (
            <div key={rule.name} className={styles.rule}>
              <dt className={styles.ruleName}>{rule.name}</dt>
              <dd className={styles.ruleText}>{rule.text}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.win}>{m.battleRulesWin}</p>
        {/* method="dialog" のフォームのボタンは、押すと dialog を閉じる（ブラウザ標準）。閉じたら onClose が呼ばれる */}
        <form method="dialog" className={styles.actions}>
          <button type="submit" className={`${buttonStyles.button} ${buttonStyles.primary}`}>
            {m.battleRulesClose}
          </button>
        </form>
      </div>
    </dialog>
  );
}
