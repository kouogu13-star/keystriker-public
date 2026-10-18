import { describe, expect, it } from "vitest";
import { INITIAL_GAME_STATE, nextGameState, type GameAction, type GameState } from "./gameFlow";

const TOTAL = 25;

/** 操作を順に流して、最後の状態を返す */
function run(actions: readonly GameAction["type"][], start: GameState = INITIAL_GAME_STATE): GameState {
  return actions.reduce<GameState>((state, type) => nextGameState(state, { type }, TOTAL), start);
}

describe("nextGameState", () => {
  it("最初はスタート前", () => {
    expect(INITIAL_GAME_STATE).toEqual({ phase: "ready", topicIndex: 0 });
  });

  it("スタート前からスタートで、1問目（番号0）の1回目のプレイ中になる", () => {
    expect(run(["start"])).toEqual({ phase: "playing", topicIndex: 0, attempt: 1 });
  });

  it("「次のお題」で番号が1つ進む", () => {
    expect(run(["start", "next"])).toEqual({ phase: "playing", topicIndex: 1, attempt: 1 });
  });

  it("25個目（番号24）の次は、1個目（番号0）に戻る", () => {
    const last: GameState = { phase: "playing", topicIndex: 24, attempt: 1 };
    expect(run(["next"], last)).toEqual({ phase: "playing", topicIndex: 0, attempt: 1 });
  });

  it("「もう一度」で、番号は同じまま回数だけ増える", () => {
    expect(run(["start", "next", "retry"])).toEqual({ phase: "playing", topicIndex: 1, attempt: 2 });
    expect(run(["start", "retry", "retry"])).toEqual({ phase: "playing", topicIndex: 0, attempt: 3 });
  });

  it("「もう一度」の後の「次のお題」で、回数が1に戻る", () => {
    expect(run(["start", "retry", "retry", "next"])).toEqual({ phase: "playing", topicIndex: 1, attempt: 1 });
  });

  it("スタート前に「次へ」や「もう一度」が来ても、壊れずスタート前のまま", () => {
    expect(run(["next"])).toEqual({ phase: "ready", topicIndex: 0 });
    expect(run(["retry"])).toEqual({ phase: "ready", topicIndex: 0 });
  });

  it("プレイ中にもう一度スタートが来ても、状態は変わらない", () => {
    const playing: GameState = { phase: "playing", topicIndex: 3, attempt: 2 };
    expect(nextGameState(playing, { type: "start" }, TOTAL)).toBe(playing);
  });

  it("お題が0個なら、スタートしてもスタート前のまま", () => {
    expect(nextGameState(INITIAL_GAME_STATE, { type: "start" }, 0)).toEqual({ phase: "ready", topicIndex: 0 });
  });

  it("「速さを変える」でスタート画面に戻り、いまのお題の番号を覚えておく", () => {
    expect(run(["start", "next", "next", "changeSpeed"])).toEqual({ phase: "ready", topicIndex: 2 });
  });

  it("「速さを変える」の後にスタートすると、同じお題の1回目から始まる", () => {
    expect(run(["start", "next", "retry", "changeSpeed", "start"])).toEqual({
      phase: "playing",
      topicIndex: 1,
      attempt: 1,
    });
  });

  it("スタート前に「速さを変える」が来ても、何も変えない", () => {
    expect(nextGameState(INITIAL_GAME_STATE, { type: "changeSpeed" }, TOTAL)).toBe(INITIAL_GAME_STATE);
  });

  it("覚えていた番号がお題の数より大きくなっていたら、1問目から始める", () => {
    expect(nextGameState({ phase: "ready", topicIndex: 30 }, { type: "start" }, TOTAL)).toEqual({
      phase: "playing",
      topicIndex: 0,
      attempt: 1,
    });
  });

  it("元の状態は変えない", () => {
    const playing: GameState = { phase: "playing", topicIndex: 0, attempt: 1 };
    nextGameState(playing, { type: "retry" }, TOTAL);
    expect(playing).toEqual({ phase: "playing", topicIndex: 0, attempt: 1 });
  });
});
