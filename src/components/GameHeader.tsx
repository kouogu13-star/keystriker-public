// 画面の上のヘッダー。左にロゴ（KEY＋STRIKER）、右に画面ごとの情報（children）を置く。
// スタート画面・盤面・結果のどれでも同じ形にする（README の「全画面ダーク×ネオンでそろえる」）。

import type { ReactNode } from "react";
import type { Messages } from "@/lib/messages";
import styles from "./GameHeader.module.css";

interface GameHeaderProps {
  readonly m: Messages;
  /** ヘッダーの右側に置くもの（「IME OFF で遊んでね」、ROUND と相手 など） */
  readonly children?: ReactNode;
}

/** ロゴ。KEY（白）＋STRIKER（水色）を少し斜めにし、横に紫の短い斜線を置く */
export function Logo({ m }: { readonly m: Messages }) {
  return (
    <p className={styles.logo}>
      {/* 斜線は見た目だけの飾りなので読み上げない */}
      <span className={styles.logoSlash} aria-hidden="true" />
      <span className={styles.logoKey}>{m.logoKey}</span>
      <span className={styles.logoStriker}>{m.logoStriker}</span>
    </p>
  );
}

export function GameHeader({ m, children }: GameHeaderProps) {
  return (
    <header className={styles.header}>
      <Logo m={m} />
      {children === undefined ? null : <div className={styles.side}>{children}</div>}
    </header>
  );
}
