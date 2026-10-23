"use client";

// スタート画面。説明、CPU を選ぶ欄、開始ボタンを出す。
// 開始ボタンには最初からフォーカスを当てる。マウスを使わなくても、Enter か Space で始められるようにするため。

import { useEffect, useRef } from "react";
import type { CpuChoice } from "@/lib/cpuChoice";
import { CPU_SPEEDS } from "@/lib/cpuSpeed";
import type { GrowingCpu } from "@/lib/growingCpu";
import { cpuSpeedName, type Messages } from "@/lib/messages";
import buttonStyles from "./GameButton.module.css";
import styles from "./StartScreen.module.css";

interface StartScreenProps {
  readonly m: Messages;
  readonly onStart: () => void;
  /** いま選ばれている CPU */
  readonly choice: CpuChoice;
  /** CPU を選び直したときに呼ぶ */
  readonly onChoiceChange: (choice: CpuChoice) => void;
  /** 成長する CPU のいまの強さ。記録を読み込み中なら null */
  readonly growing: GrowingCpu | null;
  /** ブラウザ内の記録を読み込めなかったか。そのときは成長する CPU が作れないので、理由を伝える */
  readonly storageFailed: boolean;
}

/** 成長する CPU の選択肢の横に出す文。いまの WPM か、あと何回で始まるか */
function growingDetail(growing: GrowingCpu | null, m: Messages): string {
  if (growing === null) {
    return m.growingLoading;
  }
  return growing.ready ? m.growingNow(String(growing.wpm)) : m.growingRemaining(String(growing.remaining));
}

export function StartScreen({ m, onStart, choice, onChoiceChange, growing, storageFailed }: StartScreenProps) {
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
        CPU はラジオボタンで選ぶ。fieldset と legend で「CPU の速さ」のまとまりだと読み上げにも伝わる。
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
              checked={option.id === choice}
              onChange={() => onChoiceChange(option.id)}
            />
            <span className={styles.speedName}>{cpuSpeedName(option.id, m)}</span>
            <span className={styles.speedWpm}>{m.wpmValue(String(option.wpm))}</span>
          </label>
        ))}
        {/* 成長する CPU は、横の文が長いので1行を使う。いまの WPM を数字で見せて、強くなった実感につなげる */}
        <label className={`${styles.speed} ${styles.growing}`}>
          <input
            type="radio"
            name="cpu-speed"
            value="growing"
            checked={choice === "growing"}
            onChange={() => onChoiceChange("growing")}
          />
          <span className={styles.speedName}>{m.speedGrowing}</span>
          <span className={styles.speedWpm}>{growingDetail(growing, m)}</span>
        </label>
      </fieldset>
      {storageFailed ? (
        <p className={styles.hint} role="status">
          {m.storageFailed}
        </p>
      ) : null}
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
