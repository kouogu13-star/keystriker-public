"use client";

// ゲーム全体。画面の流れ（スタート前 / プレイ中、何問目か、同じお題の何回目か）を持ち、
// スタート画面か盤面（TypingBoard）のどちらかを出す。
// 流れの決まりそのものは src/lib/gameFlow.ts の純粋関数にあり、ここはそれを呼ぶだけ。

import { useCallback, useReducer } from "react";
import { INITIAL_GAME_STATE, nextGameState, type GameAction, type GameState } from "@/lib/gameFlow";
import { getMessages } from "@/lib/messages";
import { TOPICS } from "@/lib/topics";
import { StartScreen } from "./StartScreen";
import { TypingBoard } from "./TypingBoard";

/** CPU ライバルの速さ（WPM）。速さを選べるようにするまで（Phase 1.5 タスク5）は「ふつう」に固定 */
const CPU_WPM = 45;

/** useReducer に渡す形（状態と操作だけを受け取る）に合わせる。お題の数はここで固定して渡す */
function reducer(state: GameState, action: GameAction): GameState {
  return nextGameState(state, action, TOPICS.length);
}

export function TypingGame() {
  const m = getMessages();
  const [state, dispatch] = useReducer(reducer, INITIAL_GAME_STATE);

  // 子に渡す関数を使い回す（毎回作り直すと、子の useEffect が無駄に動くことがあるため）
  const start = useCallback(() => dispatch({ type: "start" }), []);
  const retry = useCallback(() => dispatch({ type: "retry" }), []);
  const next = useCallback(() => dispatch({ type: "next" }), []);

  if (TOPICS.length === 0) {
    // お題が0個のとき（データの作り間違い）。何も打てないことを伝える
    return <p role="alert">{m.noTopics}</p>;
  }

  if (state.phase === "ready") {
    return <StartScreen m={m} onStart={start} />;
  }

  const topic = TOPICS[state.topicIndex];
  if (topic === undefined) {
    // gameFlow が範囲内の番号しか返さないので、ここには来ない想定。来たらお題が無い扱いにする
    return <p role="alert">{m.noTopics}</p>;
  }

  return (
    <TypingBoard
      // key に「何問目」と「何回目」を入れる。どちらかが変わると、盤面を丸ごと作り直す。
      // 「もう一度」でも、エンジン・打鍵の記録・ミスの跡が前の回から持ち越されないようにするため
      key={`${topic.id}-${state.attempt}`}
      topic={topic}
      counter={m.topicCounter(`${state.topicIndex + 1} / ${TOPICS.length}`)}
      onRetry={retry}
      onNext={next}
      cpuWpm={CPU_WPM}
    />
  );
}
