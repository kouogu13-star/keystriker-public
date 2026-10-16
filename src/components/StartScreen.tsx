"use client";

// スタート画面。説明と開始ボタンだけを出す。
// 開始ボタンには最初からフォーカスを当てる。マウスを使わなくても、Enter か Space で始められるようにするため。

import { useEffect, useRef } from "react";
import type { Messages } from "@/lib/messages";
import buttonStyles from "./GameButton.module.css";
import styles from "./StartScreen.module.css";

interface StartScreenProps {
  readonly m: Messages;
  readonly onStart: () => void;
}

export function StartScreen({ m, onStart }: StartScreenProps) {
  const startButtonRef = useRef<HTMLButtonElement>(null);

  // autoFocus 属性ではなく、表示した後に focus() を呼ぶ。
  // autoFocus は、読み上げソフトの利用者が状況をつかむ前に移動してしまうと嫌われやすく、lint でも注意されるため
  useEffect(() => {
    startButtonRef.current?.focus();
  }, []);

  return (
    <section className={styles.screen} aria-labelledby="start-heading">
      <h1 id="start-heading" className={styles.heading}>
        {m.startHeading}
      </h1>
      <p>{m.startDescription}</p>
      <button
        type="button"
        ref={startButtonRef}
        className={`${buttonStyles.button} ${buttonStyles.primary}`}
        onClick={onStart}
      >
        {m.startButton}
      </button>
      <p className={styles.hint}>{m.imeHint}</p>
    </section>
  );
}
