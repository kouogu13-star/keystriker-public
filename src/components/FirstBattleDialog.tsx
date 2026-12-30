"use client";

// はじめてのバトルを始める直前の案内（2026-12-30）。攻撃とガードの条件を2つだけ見せ、「バトル開始」でカウントダウンに入る。
// 全部のルールを先に読ませると始めるまでが長いので、詳しいルールは開いた人だけが読めるようにする。
// 窓の作りは BattleRulesDialog と同じ（ブラウザ標準の dialog を showModal で開く。Esc でも閉じる）

import { useEffect, useRef, type KeyboardEvent } from "react";
import type { Messages } from "@/lib/messages";
import { BattleRulesList } from "./BattleRulesList";
import dialogStyles from "./BattleRulesDialog.module.css";
import frameStyles from "./Frame.module.css";
import buttonStyles from "./GameButton.module.css";
import styles from "./FirstBattleDialog.module.css";

interface FirstBattleDialogProps {
  readonly m: Messages;
  readonly open: boolean;
  /** 相手の名前と速さ（ゆっくり 25 WPM） */
  readonly opponent: string;
  /** 打つ言葉の名前 */
  readonly languageName: string;
  /** 「バトル開始」を押したとき */
  readonly onStart: () => void;
  /** 「自分で設定して遊ぶ」を押したとき */
  readonly onCustomize: () => void;
  /** Esc で閉じたとき */
  readonly onClose: () => void;
}

/** Enter を押しっぱなしにすると、案内を開いた Enter の続きで「バトル開始」まで押され、読む前に始まってしまうので止める */
function ignoreHeldKey(event: KeyboardEvent<HTMLButtonElement>): void {
  if (event.repeat) {
    event.preventDefault();
  }
}

export function FirstBattleDialog({ m, open, opponent, languageName, onStart, onCustomize, onClose }: FirstBattleDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
      // 何もしないと、窓の中で最初に来る「詳しいルール」にフォーカスが当たる。Enter で始められるようにボタンへ移す
      startRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const points = [
    { name: m.battleRulesAttackName, text: m.firstBattleAttack },
    { name: m.battleRulesGuardName, text: m.firstBattleGuard },
  ];

  return (
    <dialog ref={dialogRef} className={`${dialogStyles.dialog} ${styles.intro}`} aria-labelledby="first-battle-title" onClose={onClose}>
      <div className={`${frameStyles.frame} ${dialogStyles.panel}`}>
        <h2 id="first-battle-title" className={dialogStyles.title}>
          {m.firstBattleButton}
        </h2>
        <ul className={styles.points}>
          {points.map((point) => (
            <li key={point.name} className={styles.point}>
              <span className={styles.pointName}>{point.name}</span>
              <span className={styles.pointText}>{point.text}</span>
            </li>
          ))}
        </ul>
        <p className={dialogStyles.win}>{m.firstBattleSetup(opponent, languageName)}</p>
        <details className={styles.details}>
          <summary className={styles.summary}>{m.firstBattleDetails}</summary>
          <div className={styles.detailsBody}>
            <BattleRulesList m={m} />
          </div>
        </details>
        <div className={styles.actions}>
          <button type="button" className={buttonStyles.button} onClick={onCustomize}>
            {m.customizeButton}
          </button>
          <button
            type="button"
            ref={startRef}
            className={`${buttonStyles.button} ${buttonStyles.primary}`}
            onKeyDown={ignoreHeldKey}
            onClick={onStart}
          >
            {m.firstBattleStart}
          </button>
        </div>
      </div>
    </dialog>
  );
}
