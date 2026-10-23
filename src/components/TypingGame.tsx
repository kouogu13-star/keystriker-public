"use client";

// ゲーム全体。画面の流れ（スタート前 / プレイ中、何問目か、同じお題の何回目か）と、CPU の速さを持ち、
// スタート画面か盤面（TypingBoard）のどちらかを出す。
// 流れの決まりそのものは src/lib/gameFlow.ts の純粋関数にあり、ここはそれを呼ぶだけ。

import { useCallback, useMemo, useReducer, useState } from "react";
import { cpuPaceOf, DEFAULT_CPU_SPEED, type CpuSpeedId } from "@/lib/cpuSpeed";
import { INITIAL_GAME_STATE, nextGameState, type GameAction, type GameState } from "@/lib/gameFlow";
import { getMessages } from "@/lib/messages";
import { TOPICS } from "@/lib/topics";
import { StartScreen } from "./StartScreen";
import { TypingBoard } from "./TypingBoard";

/** useReducer に渡す形（状態と操作だけを受け取る）に合わせる。お題の数はここで固定して渡す */
function reducer(state: GameState, action: GameAction): GameState {
  return nextGameState(state, action, TOPICS.length);
}

export function TypingGame() {
  const m = getMessages();
  const [state, dispatch] = useReducer(reducer, INITIAL_GAME_STATE);
  // CPU の速さ。ここ（スタート画面と盤面の親）で持つので、「速さを変える」で戻っても、選んだ速さを覚えている
  const [speed, setSpeed] = useState<CpuSpeedId>(DEFAULT_CPU_SPEED);

  // 子に渡す関数を使い回す（毎回作り直すと、子の useEffect が無駄に動くことがあるため）
  const start = useCallback(() => dispatch({ type: "start" }), []);
  const retry = useCallback(() => dispatch({ type: "retry" }), []);
  const next = useCallback(() => dispatch({ type: "next" }), []);
  const changeSpeed = useCallback(() => dispatch({ type: "changeSpeed" }), []);
  // CPU の動き方も使い回す。毎回新しいオブジェクトを渡すと、盤面の CPU のタイマーが描き直しのたびにやり直しになるため
  const cpuPace = useMemo(() => cpuPaceOf(speed), [speed]);

  if (TOPICS.length === 0) {
    // お題が0個のとき（データの作り間違い）。何も打てないことを伝える
    return <p role="alert">{m.noTopics}</p>;
  }

  if (state.phase === "ready") {
    return <StartScreen m={m} onStart={start} speed={speed} onSpeedChange={setSpeed} />;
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
      onChangeSpeed={changeSpeed}
      // 速さはスタート画面でしか変えられないので、盤面の途中で変わることはない
      cpuPace={cpuPace}
    />
  );
}
