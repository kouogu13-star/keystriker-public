"use client";

// 効果音を鳴らす・消すの切り替えボタン（ヘッダーの右に置く）。
// 設定は sound.ts が覚えていて、どの画面のボタンから切り替えても同じ値になる。
// 押しているかどうか（aria-pressed）と文字（SOUND ON / OFF）で状態を伝える（色だけに頼らない）。

import { useSyncExternalStore } from "react";
import type { Messages } from "@/lib/messages";
import { isMuted, isMutedOnServer, setMuted, subscribeMuted } from "@/lib/sound";
import styles from "./SoundToggle.module.css";

export function SoundToggle({ m }: { readonly m: Messages }) {
  const muted = useSyncExternalStore(subscribeMuted, isMuted, isMutedOnServer);
  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label={m.soundToggleLabel}
      aria-pressed={!muted}
      // クリックした後にフォーカスを残すと、ゲーム中の Space や Enter でボタンが押されてしまうので外す
      onMouseUp={(event) => event.currentTarget.blur()}
      onClick={() => setMuted(!muted)}
    >
      {muted ? m.soundOff : m.soundOn}
    </button>
  );
}
