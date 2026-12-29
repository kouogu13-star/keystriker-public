import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { DEFAULT_CPU_CHOICE, needsCalibration, paceForChoice, sessionCpuFor } from "./cpuChoice";

describe("最初に選んでおく CPU と、最初の3語で合わせるか", () => {
  it("最初から「成長する CPU」を選んでおく", () => {
    expect(DEFAULT_CPU_CHOICE).toBe("growing");
  });

  it("成長する CPU を選んでいて、記録から強さを決められないときだけ合わせる", () => {
    expect(needsCalibration("growing", { ready: false, remaining: 3 })).toBe(true);
    expect(needsCalibration("growing", { ready: true, wpm: 38, reactionMs: 500 })).toBe(false);
    expect(needsCalibration("normal", { ready: false, remaining: 3 })).toBe(false);
  });
});

describe("paceForChoice", () => {
  it("固定の速さは、その WPM と反応 0.4秒", () => {
    expect(paceForChoice("fast", { ready: false, remaining: 3 })).toEqual({ wpm: 70, reactionMs: 400 });
  });

  it("成長する CPU は、記録から決めた WPM と反応時間", () => {
    expect(paceForChoice("growing", { ready: true, wpm: 38, reactionMs: 500 })).toEqual({
      wpm: 38,
      reactionMs: 500,
    });
  });

  it("成長する CPU をまだ作れないときは、「ふつう」の動き方", () => {
    expect(paceForChoice("growing", { ready: false, remaining: 2 })).toEqual({ wpm: 45, reactionMs: 400 });
  });
});

describe("sessionCpuFor", () => {
  it("固定の速さは、種類と動き方を残す", () => {
    expect(sessionCpuFor("slow", { wpm: 25, reactionMs: 400 })).toEqual({
      kind: "fixed",
      speed: "slow",
      wpm: 25,
      reactionMs: 400,
    });
  });

  it("成長する CPU は、実際に走った動き方を残す（まだ作れず「ふつう」で走った回も）", () => {
    expect(sessionCpuFor("growing", { wpm: 45, reactionMs: 400 })).toEqual({
      kind: "growing",
      wpm: 45,
      reactionMs: 400,
    });
  });
});
