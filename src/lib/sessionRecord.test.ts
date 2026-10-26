import { describe, expect, it } from "vitest";
import type { KeystrokeLog, SessionRecord } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { buildSessionRecord, createSessionId, parseSessionRecord, typingWpm } from "./sessionRecord";

const BASE: SessionRecord = {
  version: 1,
  id: "id-1",
  language: "ja",
  topicId: "it-01",
  cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 },
  playedAt: 1_760_000_000_000,
  durationMs: 3000,
  reactionMs: 500,
  firstKeyCorrect: true,
  correctKeys: 13,
  misses: [{ expected: "a", pressed: "s" }],
};

describe("typingWpm", () => {
  // 打っていた時間 = durationMs − reactionMs。60,000ミリ秒 = 1分、5キー = 1単語

  it("最初のキーが正しければ 1 を引く（5キーを 1秒で → 4キー分 → 48 WPM）", () => {
    const record: SessionRecord = { ...BASE, reactionMs: 0, durationMs: 1000, correctKeys: 5, firstKeyCorrect: true };
    expect(typingWpm(record)).toBeCloseTo(48, 10);
  });

  it("最初のキーがミスなら引かない（正しい5キーは全部測り始めた後 → 60 WPM）", () => {
    const record: SessionRecord = { ...BASE, reactionMs: 0, durationMs: 1000, correctKeys: 5, firstKeyCorrect: false };
    expect(typingWpm(record)).toBeCloseTo(60, 10);
  });

  it("反応時間は打っていた時間に入れない（0.4秒 + 1秒 でも 1秒で測る）", () => {
    const record: SessionRecord = { ...BASE, reactionMs: 400, durationMs: 1400, correctKeys: 5, firstKeyCorrect: true };
    expect(typingWpm(record)).toBeCloseTo(48, 10);
  });

  it("数えるキーが 0（正しいキーが最初の1つだけ）なら null", () => {
    expect(typingWpm({ ...BASE, correctKeys: 1, firstKeyCorrect: true })).toBeNull();
  });

  it("打っていた時間が 0 なら null（0 で割らない）", () => {
    expect(typingWpm({ ...BASE, reactionMs: 3000, durationMs: 3000 })).toBeNull();
  });
});

describe("parseSessionRecord", () => {
  it("正しい形なら、そのまま読める（JSON にして戻しても同じ）", () => {
    expect(parseSessionRecord(JSON.parse(JSON.stringify(BASE)))).toEqual(BASE);
  });

  it("成長する CPU の記録も読める", () => {
    const record: SessionRecord = { ...BASE, cpu: { kind: "growing", wpm: 38, reactionMs: 500 } };
    expect(parseSessionRecord(record)).toEqual(record);
  });

  it("オブジェクトでないものは null", () => {
    expect(parseSessionRecord(null)).toBeNull();
    expect(parseSessionRecord("text")).toBeNull();
    expect(parseSessionRecord([BASE])).toBeNull();
  });

  it("版が違うと null", () => {
    expect(parseSessionRecord({ ...BASE, version: 2 })).toBeNull();
  });

  it("項目が足りない・型が違うと null", () => {
    const withoutTopic: Record<string, unknown> = { ...BASE };
    delete withoutTopic.topicId;
    expect(parseSessionRecord(withoutTopic)).toBeNull();
    expect(parseSessionRecord({ ...BASE, durationMs: "3000" })).toBeNull();
    expect(parseSessionRecord({ ...BASE, firstKeyCorrect: 1 })).toBeNull();
    expect(parseSessionRecord({ ...BASE, language: "fr" })).toBeNull();
  });

  it("マイナス・数でない時間、小数のキー数は null", () => {
    expect(parseSessionRecord({ ...BASE, reactionMs: -1 })).toBeNull();
    expect(parseSessionRecord({ ...BASE, durationMs: Number.NaN })).toBeNull();
    expect(parseSessionRecord({ ...BASE, correctKeys: 2.5 })).toBeNull();
  });

  it("最初のキーが、打ち切りより後なのは null", () => {
    expect(parseSessionRecord({ ...BASE, reactionMs: 3001, durationMs: 3000 })).toBeNull();
  });

  it("CPU の形がおかしいと null（知らない種類、知らない速さ、速さ 0）", () => {
    expect(parseSessionRecord({ ...BASE, cpu: { kind: "boss", wpm: 45, reactionMs: 400 } })).toBeNull();
    expect(
      parseSessionRecord({ ...BASE, cpu: { kind: "fixed", speed: "turbo", wpm: 45, reactionMs: 400 } }),
    ).toBeNull();
    expect(parseSessionRecord({ ...BASE, cpu: { kind: "growing", wpm: 0, reactionMs: 400 } })).toBeNull();
  });

  it("ミスの形がおかしいと null", () => {
    expect(parseSessionRecord({ ...BASE, misses: "a" })).toBeNull();
    expect(parseSessionRecord({ ...BASE, misses: [{ expected: "a" }] })).toBeNull();
  });
});

describe("buildSessionRecord", () => {
  function log(expectedKey: string, pressedKey: string): KeystrokeLog {
    return { expectedKey, pressedKey, isCorrect: expectedKey === pressedKey, intervalMs: null, timestamp: 0 };
  }

  const CONTEXT = {
    id: "id-9",
    language: "ja",
    topicId: "it-04",
    cpu: { kind: "fixed", speed: "fast", wpm: 70, reactionMs: 400 },
    playedAt: 1_760_000_000_000,
  } as const;

  it("打鍵ログから、正しいキー数・ミス・最初のキーの正誤・押すべきキーごとの回数を数える（版2）", () => {
    const logs = [log("k", "k"), log("u", "i"), log("u", "u")];
    const built = buildSessionRecord({ durationMs: 1800, reactionMs: 450, logs }, CONTEXT);
    expect(built).toEqual({
      version: 2,
      id: "id-9",
      language: "ja",
      topicId: "it-04",
      cpu: { kind: "fixed", speed: "fast", wpm: 70, reactionMs: 400 },
      playedAt: 1_760_000_000_000,
      durationMs: 1800,
      reactionMs: 450,
      firstKeyCorrect: true,
      correctKeys: 2,
      misses: [{ expected: "u", pressed: "i" }],
      // u はミスした回も「押すべきだった回」に数えるので 2回
      expectedCounts: { k: 1, u: 2 },
    });
  });

  it("最初のキーがミスなら firstKeyCorrect は false", () => {
    const logs = [log("k", "j"), log("k", "k")];
    expect(buildSessionRecord({ durationMs: 1000, reactionMs: 300, logs }, CONTEXT).firstKeyCorrect).toBe(false);
  });

  it("作った記録は、形の確認をそのまま通る（保存して読み直せる）", () => {
    const built = buildSessionRecord({ durationMs: 1000, reactionMs: 300, logs: [log("a", "a")] }, CONTEXT);
    expect(parseSessionRecord(JSON.parse(JSON.stringify(built)))).toEqual(built);
  });
});

describe("createSessionId", () => {
  it("毎回ちがう文字を返す", () => {
    expect(createSessionId()).not.toBe(createSessionId());
  });
});

describe("parseSessionRecord（版2）", () => {
  const V2: SessionRecord = { ...BASE, version: 2, expectedCounts: { a: 3, " ": 1 } };

  it("版2の記録を、押すべきキーごとの回数ごと読める（JSON にして戻しても同じ）", () => {
    expect(parseSessionRecord(JSON.parse(JSON.stringify(V2)))).toEqual(V2);
  });

  it("版1の記録も、今までどおり読める（回数は持たない）", () => {
    const parsed = parseSessionRecord(JSON.parse(JSON.stringify(BASE)));
    expect(parsed?.version).toBe(1);
    expect(parsed).not.toHaveProperty("expectedCounts");
  });

  it("版2なのに回数が無い・形が違うと null", () => {
    expect(parseSessionRecord({ ...BASE, version: 2 })).toBeNull();
    expect(parseSessionRecord({ ...BASE, version: 2, expectedCounts: { a: -1 } })).toBeNull();
    expect(parseSessionRecord({ ...BASE, version: 2, expectedCounts: { a: 1.5 } })).toBeNull();
    expect(parseSessionRecord({ ...BASE, version: 2, expectedCounts: [1, 2] })).toBeNull();
  });
});
