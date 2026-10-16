"use client";

// 盤面。お題を表示し、押されたキーをエンジンに渡して、結果を見せる。
// 判定はエンジン（src/engines/）の仕事。ここでは判定を書かない。
// 正誤は色だけに頼らず、下線（打てた）・枠（いま打つ）・✕印と点線（ミス）でも伝える。

import { useEffect, useRef, useState } from "react";
import { JapaneseEngine } from "@/engines/japanese/japaneseEngine";
import { EmptyReadingError, UnsupportedCharacterError } from "@/engines/japanese/errors";
import { createKeystrokeLog, shouldJudgeKey } from "@/lib/keystrokeLog";
import { describeKey, getMessages, type Messages } from "@/lib/messages";
import { addMissedIndex, buildReadingCells, type ReadingCell } from "@/lib/readingView";
import { topMissedKeys } from "@/lib/missKeys";
import { computeStats } from "@/lib/stats";
import type { Topic } from "@/lib/topics";
import type { KeystrokeLog } from "@/types/typing";
import { ResultPanel, type ResultData } from "./ResultPanel";
import buttonStyles from "./GameButton.module.css";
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
  /** ミスしたかなの位置。打ち終えた後も跡を残すために持っておく */
  readonly missedIndexes: ReadonlySet<number>;
  /** これまでのミスの回数。揺れのアニメーションを、連続ミスでも毎回やり直すために使う */
  readonly missCount: number;
  /** 打ち切ったときの結果。打っている間は null（表示は打ち切ったときだけ） */
  readonly result: ResultData | null;
}

type Session =
  | { readonly ok: true; readonly engine: JapaneseEngine; readonly view: BoardView }
  | { readonly ok: false; readonly message: string };

/** ミスの記録（エンジンは持っていないので、画面側で積み上げる） */
interface MissRecord {
  readonly missedIndexes: ReadonlySet<number>;
  readonly missCount: number;
}

const NO_MISSES: MissRecord = { missedIndexes: new Set<number>(), missCount: 0 };

function snapshot(engine: JapaneseEngine, lastKey: LastKey | null, misses: MissRecord): BoardView {
  const progress = engine.getProgress();
  return {
    completedKana: progress.completedKana,
    typedInCurrentKana: progress.typedInCurrentKana,
    nextKey: engine.peekExpectedKey(),
    finished: engine.isFinished(),
    lastKey,
    missedIndexes: misses.missedIndexes,
    missCount: misses.missCount,
    result: null,
  };
}

/** エンジンを作ってお題をセットする。お題が悪いときは、型のあるエラーを画面用の文に直す */
function createSession(topic: Topic, m: Messages): Session {
  const engine = new JapaneseEngine();
  try {
    engine.start(topic.text, topic.reading);
  } catch (error: unknown) {
    if (error instanceof EmptyReadingError || error instanceof UnsupportedCharacterError) {
      return { ok: false, message: m.topicUnusable(error.message) };
    }
    // 想定外のエラーは握りつぶさず、そのまま投げる
    throw error;
  }
  return { ok: true, engine, view: snapshot(engine, null, NO_MISSES) };
}

/** かな1文字に付ける CSS クラスを決める。状態ごとに、色以外の目印（下線・枠・点線）も付く */
function cellClassName(cell: ReadingCell, shaking: boolean): string {
  // CSS Modules の型では、どのクラスも「無いかもしれない」（undefined）扱いになる。
  // 「まだ」のかなは目印が無いので、実際に CSS にクラスが無い。最後に undefined を取り除く
  const names: (string | undefined)[] = [
    styles.cell,
    styles[cell.state],
    cell.missed ? styles.missed : undefined,
    shaking ? styles.shake : undefined,
  ];
  return names.filter((name): name is string => name !== undefined).join(" ");
}

function statusMessage(view: BoardView, m: Messages): string {
  if (view.finished) {
    return m.done;
  }
  if (view.lastKey === null) {
    return m.pressToStart;
  }
  const shown = describeKey(view.lastKey.key, m);
  // ミスの文には ✕ が付く（色が見えなくてもミスだとわかるように。文言は messages.ts）
  return view.lastKey.isCorrect ? m.keyCorrect(shown) : m.keyMiss(shown);
}

interface TypingBoardProps {
  readonly topic: Topic;
  /** いま何問目かの表示（「お題 3 / 25」など） */
  readonly counter: string;
  /** 「もう一度（同じお題）」ボタンが押されたときに呼ぶ */
  readonly onRetry: () => void;
  /** 「次のお題」ボタンが押されたときに呼ぶ */
  readonly onNext: () => void;
}

export function TypingBoard({ topic, counter, onRetry, onNext }: TypingBoardProps) {
  // 文言は辞書から引く（直書きしない）。言語の切り替えを作るまでは日本語
  const m = getMessages();
  // 最初の1回だけ作る。再描画のたびに作り直さない
  const [session] = useState<Session>(() => createSession(topic, m));
  const [view, setView] = useState<BoardView | null>(session.ok ? session.view : null);
  // 打鍵ログ。1打ごとに描き直す必要はないので、state ではなく ref（描き直しのきっかけにならない入れ物）に溜める
  const logsRef = useRef<KeystrokeLog[]>([]);
  // 打ち切ったときにフォーカスを当てる「次のお題」ボタン
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const finished = view?.finished ?? false;

  // 打ち切ったら「次のお題」ボタンにフォーカスを当てる。
  // こうすると、Enter でも Space でもボタンが押せる（ブラウザ標準の動き）。自前で Enter を見る必要がない
  useEffect(() => {
    if (finished) {
      nextButtonRef.current?.focus();
    }
  }, [finished]);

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
      // 打ち切った後のキーは、ミスにも記録にも数えない（エンジンの注意点）。
      // ここで何もせずに返すので、Enter や Space はフォーカスのあるボタンにそのまま届く
      if (engine.isFinished()) {
        return;
      }
      // 名前付きのキー（Shift など）、押しっぱなし、IME の入力中は、判定にも記録にも数えない。
      // 何を外すかの決まりは、テストできるよう shouldJudgeKey（src/lib/keystrokeLog.ts）にまとめてある
      if (!shouldJudgeKey(event)) {
        return;
      }
      // スペースでページが下に動くのを防ぐ
      event.preventDefault();

      // ミスは「いま打っているかな」のもの。キーを渡す前の位置を控えておく
      const indexBeforeKey = engine.getProgress().completedKana;
      // 押すべきだったキーは、押す「前」に聞いておく（押した後では次のキーに変わってしまう）
      const expectedKey = engine.peekExpectedKey();
      const result = engine.handleKey(event.key);

      // 打鍵ログを1件足す。打ち切る前なら押すべきキーは必ずあるので、null は来ない想定。
      // 万一 null なら、正しくないログを混ぜないよう記録しない
      if (expectedKey !== null) {
        const logs = logsRef.current;
        logs.push(
          createKeystrokeLog(
            { expectedKey, pressedKey: event.key, isCorrect: result.isCorrect, timestamp: Date.now() },
            logs[logs.length - 1] ?? null,
          ),
        );
      }

      const lastKey: LastKey = { key: event.key, isCorrect: result.isCorrect };
      // エンジンの読み取りと成績の計算は、ここ（キーを処理した直後）で済ませる。
      // 下の更新関数の中で読むと、React が後で呼んだときに状態がずれるおそれがあるため
      const base: BoardView = {
        ...snapshot(engine, lastKey, NO_MISSES),
        // 結果は、打ち切ったときに一度だけ計算する
        result: result.isFinished
          ? { stats: computeStats(logsRef.current), topMissKeys: topMissedKeys(logsRef.current) }
          : null,
      };
      setView((prev) => {
        const misses: MissRecord = prev ?? NO_MISSES;
        if (result.isCorrect) {
          return { ...base, missedIndexes: misses.missedIndexes, missCount: misses.missCount };
        }
        return {
          ...base,
          missedIndexes: addMissedIndex(misses.missedIndexes, indexBeforeKey),
          missCount: misses.missCount + 1,
        };
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [session]);

  if (!session.ok || view === null) {
    return (
      <section className={styles.board}>
        <p role="alert">{session.ok ? m.setupFailed : session.message}</p>
      </section>
    );
  }

  const cells = buildReadingCells(topic.reading, view.completedKana, view.missedIndexes);
  // 直前のキーがミスなら、いま打つかなを揺らす（動きを減らす設定のときは CSS 側で止める）
  const justMissed = view.lastKey !== null && !view.lastKey.isCorrect;

  return (
    <section className={styles.board} aria-label={m.boardLabel}>
      <p className={styles.counter}>{counter}</p>
      <p className={styles.text}>{topic.text}</p>
      <p className={styles.reading}>
        {cells.map((cell, index) => {
          const shaking = justMissed && cell.state === "current";
          return (
            <span
              // 揺れているかなは、ミスのたびに key を変えて作り直す。
              // こうしないと、2回目以降のミスでアニメーションが再生されない
              key={shaking ? `${index}-miss-${view.missCount}` : `${index}`}
              className={cellClassName(cell, shaking)}
            >
              {cell.char}
              {cell.missed ? (
                // ✕ は見た目の目印。読み上げでは、下の状態メッセージでミスを伝える
                <span className={styles.missMark} aria-hidden="true">
                  ✕
                </span>
              ) : null}
            </span>
          );
        })}
      </p>
      <p className={styles.next}>
        {m.nextKeyLabel}
        <kbd>{view.nextKey === null ? m.nextKeyNone : describeKey(view.nextKey, m)}</kbd>
        {view.typedInCurrentKana !== "" ? m.typingInProgress(view.typedInCurrentKana) : ""}
      </p>
      <p className={styles.status} aria-live="polite">
        {statusMessage(view, m)}
      </p>
      {view.result !== null ? <ResultPanel result={view.result} m={m} /> : null}
      {view.finished ? (
        <div className={buttonStyles.row}>
          <button type="button" className={buttonStyles.button} onClick={onRetry}>
            {m.retryButton}
          </button>
          <button
            type="button"
            ref={nextButtonRef}
            className={`${buttonStyles.button} ${buttonStyles.primary}`}
            onClick={onNext}
          >
            {m.nextButton}
          </button>
        </div>
      ) : null}
      <p className={styles.hint}>{m.imeHint}</p>
    </section>
  );
}
