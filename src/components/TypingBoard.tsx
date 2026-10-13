"use client";

// 盤面。お題を表示し、押されたキーをエンジンに渡して、結果を文字で見せる。
// 判定はエンジン（src/engines/）の仕事。ここでは判定を書かない。
// 色分けはタスク2でやる。今は、色に頼らず文字で状態を伝える。

import { useEffect, useState } from "react";
import { JapaneseEngine } from "@/engines/japanese/japaneseEngine";
import { EmptyReadingError, UnsupportedCharacterError } from "@/engines/japanese/errors";
import { splitReading } from "@/lib/readingView";
import type { Topic } from "@/lib/topics";
import styles from "./TypingBoard.module.css";

interface LastKey {
  readonly key: string;
  readonly isCorrect: boolean;
}

/** 画面に見せる状態（エンジンの中身を、描画用に写し取ったもの） */
interface BoardView {
  readonly completedKana: number;
  readonly typedInCurrentKana: string;
  readonly nextKey: string | null;
  readonly finished: boolean;
  readonly lastKey: LastKey | null;
}

type Session =
  | { readonly ok: true; readonly engine: JapaneseEngine; readonly view: BoardView }
  | { readonly ok: false; readonly message: string };

function snapshot(engine: JapaneseEngine, lastKey: LastKey | null): BoardView {
  const progress = engine.getProgress();
  return {
    completedKana: progress.completedKana,
    typedInCurrentKana: progress.typedInCurrentKana,
    nextKey: engine.peekExpectedKey(),
    finished: engine.isFinished(),
    lastKey,
  };
}

/** エンジンを作ってお題をセットする。お題が悪いときは、型のあるエラーを画面用の文に直す */
function createSession(topic: Topic): Session {
  const engine = new JapaneseEngine();
  try {
    engine.start(topic.text, topic.reading);
  } catch (error: unknown) {
    if (error instanceof EmptyReadingError || error instanceof UnsupportedCharacterError) {
      return { ok: false, message: `このお題は使えない: ${error.message}` };
    }
    // 想定外のエラーは握りつぶさず、そのまま投げる
    throw error;
  }
  return { ok: true, engine, view: snapshot(engine, null) };
}

function describeKey(key: string): string {
  return key === " " ? "スペース" : key;
}

function statusMessage(view: BoardView): string {
  if (view.finished) {
    return "完了！";
  }
  if (view.lastKey === null) {
    return "キーを打つとスタート";
  }
  const shown = describeKey(view.lastKey.key);
  return view.lastKey.isCorrect ? `OK（${shown}）` : `ミス（${shown} は違うよ）`;
}

interface TypingBoardProps {
  readonly topic: Topic;
}

export function TypingBoard({ topic }: TypingBoardProps) {
  // 最初の1回だけ作る。再描画のたびに作り直さない
  const [session] = useState<Session>(() => createSession(topic));
  const [view, setView] = useState<BoardView | null>(session.ok ? session.view : null);

  useEffect(() => {
    if (!session.ok) {
      return;
    }
    const { engine } = session;
    const onKeyDown = (event: KeyboardEvent): void => {
      // ショートカット（Ctrl+C など）は邪魔しない
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      // 打ち切った後のキーは、ミスに数えない（エンジンの注意点）
      if (engine.isFinished()) {
        return;
      }
      const result = engine.handleKey(event.key);
      if (event.key.length === 1) {
        // スペースでページが下に動くのを防ぐ
        event.preventDefault();
      }
      setView(snapshot(engine, { key: event.key, isCorrect: result.isCorrect }));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [session]);

  if (!session.ok || view === null) {
    return (
      <section className={styles.board}>
        <p role="alert">{session.ok ? "準備に失敗した" : session.message}</p>
      </section>
    );
  }

  const parts = splitReading(topic.reading, view.completedKana);

  return (
    <section className={styles.board} aria-label="タイピング練習">
      <p className={styles.text}>{topic.text}</p>
      <p className={styles.reading}>
        <span className={styles.done}>{parts.done}</span>
        <span>{parts.rest}</span>
      </p>
      <p className={styles.next}>
        次のキー: <kbd>{view.nextKey === null ? "なし" : describeKey(view.nextKey)}</kbd>
        {view.typedInCurrentKana !== "" ? `（打ちかけ: ${view.typedInCurrentKana}）` : ""}
      </p>
      <p className={styles.status} aria-live="polite">
        {statusMessage(view)}
      </p>
      <p className={styles.hint}>日本語入力（IME）がオンだと反応しない。半角英数にしてから打ってね。</p>
    </section>
  );
}
