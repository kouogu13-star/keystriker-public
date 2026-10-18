"use client";

// スタート画面。説明、CPU の速さを選ぶ欄、開始ボタンを出す。
// 開始ボタンには最初からフォーカスを当てる。マウスを使わなくても、Enter か Space で始められるようにするため。

import { useEffect, useRef } from "react";
import { CPU_SPEEDS, type CpuSpeedId } from "@/lib/cpuSpeed";
import { cpuSpeedName, type Messages } from "@/lib/messages";
import buttonStyles from "./GameButton.module.css";
import styles from "./StartScreen.module.css";

interface StartScreenProps {
  readonly m: Messages;
  readonly onStart: () => void;
  /** いま選ばれている CPU の速さ */
  readonly speed: CpuSpeedId;
  /** 速さを選び直したときに呼ぶ */
  readonly onSpeedChange: (speed: CpuSpeedId) => void;
}

export function StartScreen({ m, onStart, speed, onSpeedChange }: StartScreenProps) {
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
      {/*
        速さはラジオボタンで選ぶ。fieldset と legend で「CPU の速さ」のまとまりだと読み上げにも伝わる。
        選んだものには丸い印が付くので、色が見えなくてもわかる。矢印キーでも選び直せる（ブラウザ標準の動き）
      */}
      <fieldset className={styles.speeds}>
        <legend className={styles.legend}>{m.speedLegend}</legend>
        {CPU_SPEEDS.map((option) => (
          <label key={option.id} className={styles.speed}>
            <input
              type="radio"
              name="cpu-speed"
              value={option.id}
              checked={option.id === speed}
              onChange={() => onSpeedChange(option.id)}
            />
            <span className={styles.speedName}>{cpuSpeedName(option.id, m)}</span>
            <span className={styles.speedWpm}>{m.wpmValue(String(option.wpm))}</span>
          </label>
        ))}
      </fieldset>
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
