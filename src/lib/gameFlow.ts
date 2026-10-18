// 画面の流れ（スタート前 / プレイ中、何問目か、同じお題の何回目か）を決める。
// 「いまの状態」と「操作」を受け取って「次の状態」を返す純粋な関数にしておく。
// 画面（React）から切り離すと、ボタンを押したときの流れを単体テストで確かめられる。

import { nextTopicIndex } from "./topics";

/** 画面の状態 */
export type GameState =
  /**
   * スタート前。スタート画面を出す。topicIndex は、スタートしたときに始めるお題の番号（0 始まり）。
   * 「速さを変える」で戻ってきたときは、さっきのお題の番号が入る（同じお題で速さを比べやすくするため）
   */
  | { readonly phase: "ready"; readonly topicIndex: number }
  /** プレイ中。topicIndex は何問目か（0 始まり）、attempt は同じお題の何回目か（1 始まり） */
  | { readonly phase: "playing"; readonly topicIndex: number; readonly attempt: number };

/** 画面で起きる操作 */
export type GameAction =
  /** スタートボタン */
  | { readonly type: "start" }
  /** 「もう一度（同じお題）」ボタン */
  | { readonly type: "retry" }
  /** 「次のお題」ボタン */
  | { readonly type: "next" }
  /** 「速さを変える」ボタン（スタート画面に戻る） */
  | { readonly type: "changeSpeed" };

/** 最初の状態（スタート前。1問目から始める） */
export const INITIAL_GAME_STATE: GameState = { phase: "ready", topicIndex: 0 };

/**
 * 次の状態を返す。元の状態は変えない（React の state は、作り直さないと再描画されないため）。
 * その状態では意味のない操作（スタート前の「次へ」など）が来たら、何も変えずに同じ状態を返す。
 * @param state いまの状態
 * @param action 起きた操作
 * @param totalTopics お題の数
 */
export function nextGameState(state: GameState, action: GameAction, totalTopics: number): GameState {
  switch (action.type) {
    case "start": {
      // お題が1つも無ければ、始められない。スタート前のままにする
      if (state.phase !== "ready" || totalTopics <= 0) {
        return state;
      }
      // お題の数が減っていても範囲外にならないよう、収まらない番号は1問目に戻す
      const topicIndex = state.topicIndex >= 0 && state.topicIndex < totalTopics ? state.topicIndex : 0;
      return { phase: "playing", topicIndex, attempt: 1 };
    }
    case "retry":
      if (state.phase !== "playing") {
        return state;
      }
      // 番号は同じまま、回数だけ増やす。回数が変わると、画面は盤面を作り直す
      return { ...state, attempt: state.attempt + 1 };
    case "next":
      if (state.phase !== "playing") {
        return state;
      }
      // 25個目の次は1個目に戻る（nextTopicIndex の決まり）。新しいお題なので回数は1に戻す
      return { phase: "playing", topicIndex: nextTopicIndex(state.topicIndex, totalTopics), attempt: 1 };
    case "changeSpeed":
      if (state.phase !== "playing") {
        return state;
      }
      // スタート画面に戻る。いまのお題の番号を覚えておき、次のスタートで同じお題から始める
      return { phase: "ready", topicIndex: state.topicIndex };
  }
}
