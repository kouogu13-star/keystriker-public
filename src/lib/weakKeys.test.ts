import { describe, expect, it } from "vitest";
import type { SessionMiss, SessionRecord, SessionRecordV2 } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { practiceKeysFrom, WEAK_RECENT_COUNT, weakKeysFrom } from "./weakKeys";

/**
 * お題にキーが出てきた回数と、ミスした押すべきキーの一覧から、版2の記録を作る。
 * 本物の記録と同じく、expectedCounts には打ち直しの分も入れる（出てきた回数 + そのキーのミスの数）
 */
function play(appearances: Record<string, number>, missedKeys: readonly string[] = []): SessionRecordV2 {
  const misses: SessionMiss[] = missedKeys.map((expected) => ({ expected, pressed: "?" }));
  const expectedCounts: Record<string, number> = { ...appearances };
  for (const key of missedKeys) {
    expectedCounts[key] = (expectedCounts[key] ?? 0) + 1;
  }
  return {
    version: 2,
    id: "id",
    language: "ja",
    topicId: "it-01",
    cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 },
    playedAt: 1_760_000_000_000,
    durationMs: 3000,
    reactionMs: 400,
    firstKeyCorrect: true,
    correctKeys: 10,
    misses,
    expectedCounts,
  };
}

describe("weakKeysFrom", () => {
  it("記録が無ければ空（印を出さない）", () => {
    expect(weakKeysFrom([])).toEqual([]);
  });

  it("打ち直しは「打った回数」に数えない: u が3回出るお題で3回ミスしても、3回打って3回ミスなので、まだ候補にしない（画面確認で見つけた点）", () => {
    // 本物の記録では expectedCounts の u は 6（出てきた3回 + 打ち直し3回）。前は「6回打って3回ミス」で、1回で苦手キーになっていた
    const record = play({ u: 3 }, ["u", "u", "u"]);
    expect(record.expectedCounts.u).toBe(6);
    expect(weakKeysFrom([record])).toEqual([]);
  });

  it("同じお題をもう1回遊ぶと、出てきた回数が 6回になり、候補になる", () => {
    const record = play({ u: 3 }, ["u", "u", "u"]);
    expect(weakKeysFrom([record, record])).toEqual([{ key: "u", attempts: 6, misses: 6, missRate: 1 }]);
  });

  it("1つの場所で何回もミスすると、ミス率は 1 を超えることがある", () => {
    // 5回出てきて、そのうち1か所で6回ミスした
    expect(weakKeysFrom([play({ k: 5 }, ["k", "k", "k", "k", "k", "k"])])).toEqual([
      { key: "k", attempts: 5, misses: 6, missRate: 1.2 },
    ]);
  });

  it("5回以上打っていて2回以上ミスしたキーが候補。ミス率も返す", () => {
    expect(weakKeysFrom([play({ h: 5 }, ["h", "h"])])).toEqual([{ key: "h", attempts: 5, misses: 2, missRate: 0.4 }]);
  });

  it("押すべきだった回数が 4回なら、2回ミスしても候補にしない（境目）", () => {
    expect(weakKeysFrom([play({ h: 4 }, ["h", "h"])])).toEqual([]);
  });

  it("ミスが1回なら、ミス率が高くても候補にしない（境目）", () => {
    expect(weakKeysFrom([play({ h: 5 }, ["h"])])).toEqual([]);
  });

  it("何回分かの記録を合わせて数える", () => {
    const records = [play({ k: 3 }, ["k"]), play({ k: 3 }, ["k"])];
    expect(weakKeysFrom(records)).toEqual([{ key: "k", attempts: 6, misses: 2, missRate: 2 / 6 }]);
  });

  it("候補が4つ以上なら、ミス率の高い上位3つ", () => {
    const record = play({ a: 5, b: 5, c: 5, d: 5 }, ["a", "a", "b", "b", "b", "c", "c", "c", "c", "d", "d", "d", "d", "d"]);
    expect(weakKeysFrom([record]).map((weak) => weak.key)).toEqual(["d", "c", "b"]);
  });

  it("ミス率が同じなら、ミスした回数が多い方。それも同じなら、キーの文字の順", () => {
    // x: 2/5、y: 4/10（同じ 0.4、ミスは y が多い）、z と w: 2/5（x と同じ）
    const record = play({ x: 5, y: 10, z: 5, w: 5 }, ["x", "x", "y", "y", "y", "y", "z", "z", "w", "w"]);
    expect(weakKeysFrom([record]).map((weak) => weak.key)).toEqual(["y", "w", "x"]);
  });

  it(`新しい方の ${WEAK_RECENT_COUNT}回だけを見る（21回前のミスは数えない）`, () => {
    const old = play({ h: 5 }, ["h", "h", "h"]);
    const recent = Array.from({ length: WEAK_RECENT_COUNT }, () => play({ h: 5 }));
    expect(weakKeysFrom([old, ...recent])).toEqual([]);
    expect(weakKeysFrom([old, ...recent.slice(1)])).toEqual([
      { key: "h", attempts: 100, misses: 3, missRate: 0.03 },
    ]);
  });

  it("版1の記録（押すべきキーの回数が無い）は数えない", () => {
    const v1: SessionRecord = {
      version: 1,
      id: "old",
      language: "ja",
      topicId: "it-01",
      cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 },
      playedAt: 1_760_000_000_000,
      durationMs: 3000,
      reactionMs: 400,
      firstKeyCorrect: true,
      correctKeys: 10,
      misses: [
        { expected: "h", pressed: "j" },
        { expected: "h", pressed: "j" },
      ],
    };
    expect(weakKeysFrom([v1, play({ h: 5 })])).toEqual([]);
  });

  it("どの速さの CPU と遊んだ回も、同じように数える", () => {
    const growing: SessionRecordV2 = { ...play({ h: 3 }, ["h"]), cpu: { kind: "growing", wpm: 40, reactionMs: 500 } };
    const fast: SessionRecordV2 = { ...play({ h: 2 }, ["h"]), cpu: { kind: "fixed", speed: "fast", wpm: 70, reactionMs: 400 } };
    expect(weakKeysFrom([growing, fast]).map((weak) => weak.key)).toEqual(["h"]);
  });
});

describe("practiceKeysFrom（次の試合に多めに入れるキー）", () => {
  it("苦手キーが先。空きがあれば、打った回数が足りないままミスしているキーを足す", () => {
    const record = play({ a: 10, z: 1, f: 2, k: 10 }, ["a", "a", "z", "f"]);
    expect(weakKeysFrom([record]).map((weak) => weak.key)).toEqual(["a"]);
    expect(practiceKeysFrom([record])).toEqual(["a", "z", "f"]);
  });

  it("5回打ってミスが1回だけなら、苦手ではないと分かったので外れる", () => {
    expect(practiceKeysFrom([play({ z: 1 }, ["z"]), play({ z: 4 })])).toEqual([]);
  });

  it("多くて3つ。記録やミスが無ければ空", () => {
    expect(practiceKeysFrom([play({ z: 1, f: 1, w: 1, p: 1 }, ["z", "f", "w", "p"])])).toHaveLength(3);
    expect(practiceKeysFrom([])).toEqual([]);
    expect(practiceKeysFrom([play({ a: 5 })])).toEqual([]);
  });
});
