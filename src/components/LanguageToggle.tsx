"use client";

// 打つ言葉（日本語 / 英語）を選ぶ切り替え（2026-11-18）。スタート画面のヘッダーの右、SOUND の隣に置く。
// 中身は本物のラジオボタン（矢印キーでも選び直せる。ブラウザ標準の動き）。
// 選んでいるほうは「水色の塗り」、ほかは「細い枠だけ」で示す（色だけに頼らない）。

import type { Messages } from "@/lib/messages";
import type { Language } from "@/types/typing";
import styles from "./LanguageToggle.module.css";

interface LanguageToggleProps {
  readonly m: Messages;
  readonly language: Language;
  readonly onChange: (language: Language) => void;
}

export function LanguageToggle({ m, language, onChange }: LanguageToggleProps) {
  const options: readonly { readonly value: Language; readonly label: string }[] = [
    { value: "ja", label: m.languageJa },
    { value: "en", label: m.languageEn },
  ];
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{m.languageLegend}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={`${styles.option} ${option.value === language ? styles.selected : ""}`}
        >
          <input
            type="radio"
            className={styles.radio}
            name="typing-language"
            value={option.value}
            checked={option.value === language}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}
