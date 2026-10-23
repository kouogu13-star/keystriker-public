import { describe, expect, it } from "vitest";
import type { SessionRecord } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { defaultCpuChoice, paceForChoice, sessionCpuFor } from "./cpuChoice";

/** 60 WPM（打つ速さ）・反応 0.5秒の記録。正しい11キー（1 を引いて10キー）を 2秒で打った */
function play(id: string): SessionRecord {
  return {
    version: 1,
    id,
    language: "ja",
    topicId: "it-01",
    cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 },
    playedAt: 1_760_000_000_000,
    durationMs: 2500,
    reactionMs: 500,
    firstKeyCorrect: true,
    correctKeys: 11,
    misses: [],
  };
}

describe("defaultCpuChoice", () => {
  it("読み込み中（null）は「ふつう」", () => {
    expect(defaultCpuChoice(null)).toBe("normal");
  });

  it("使える記録が3回より少なければ「ふつう」", () => {
    expect(defaultCpuChoice([])).toBe("normal");
    expect(defaultCpuChoice([play("a"), play("b")])).toBe("normal");
  });

  it("3回以上なら「成長する CPU」", () => {
    expect(defaultCpuChoice([play("a"), play("b"), play("c")])).toBe("growing");
  });

  it("反応時間が3秒を超えた回は数えない（2回 + 長すぎる1回なら、まだ「ふつう」）", () => {
    const slow: SessionRecord = { ...play("c"), reactionMs: 3500, durationMs: 5500 };
    expect(defaultCpuChoice([play("a"), play("b"), slow])).toBe("normal");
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
