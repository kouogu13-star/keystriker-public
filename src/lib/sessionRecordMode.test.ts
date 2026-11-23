import { describe, expect, it } from "vitest";
import type { KeystrokeLog, SessionRecord } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { buildSessionRecord, parseSessionRecord } from "./sessionRecord";

// 記録の「試合の種類」（2026-11-23〜）。BATTLE RACE の回だけ mode: "battle" を持ち、無い記録は通常レース
const BASE: SessionRecord = {
  version: 2,
  id: "id-1",
  language: "en",
  topicId: "it-01,it-02",
  cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 },
  playedAt: 1_760_000_000_000,
  durationMs: 3000,
  reactionMs: 500,
  firstKeyCorrect: true,
  correctKeys: 13,
  misses: [],
  expectedCounts: { a: 13 },
};

const LOGS: readonly KeystrokeLog[] = [
  { expectedKey: "a", pressedKey: "a", isCorrect: true, timestamp: 1000, intervalMs: null },
  { expectedKey: "b", pressedKey: "b", isCorrect: true, timestamp: 1200, intervalMs: 200 },
];

const CONTEXT = {
  id: "id-2",
  language: "en" as const,
  topicId: "it-01",
  cpu: { kind: "fixed" as const, speed: "normal" as const, wpm: 45, reactionMs: 400 },
  playedAt: 1_760_000_000_000,
};

describe("記録の試合の種類（mode）", () => {
  it("BATTLE RACE の記録は、mode を持ったまま読める", () => {
    const record: SessionRecord = { ...BASE, mode: "battle" };
    expect(parseSessionRecord(JSON.parse(JSON.stringify(record)))).toEqual(record);
  });

  it("mode の無い記録（前からの記録・通常レース）は、mode を足さずにそのまま読める", () => {
    const parsed = parseSessionRecord(JSON.parse(JSON.stringify(BASE)));
    expect(parsed).toEqual(BASE);
    expect(parsed !== null && "mode" in parsed).toBe(false);
  });

  it("読めない mode の値でも、記録は捨てずに通常レースとして読む", () => {
    const parsed = parseSessionRecord({ ...BASE, mode: "unknown" });
    expect(parsed).toEqual(BASE);
  });

  it("作るときは、BATTLE RACE のときだけ mode を入れる（通常レースの記録の形は今までと同じ）", () => {
    const play = { durationMs: 2000, reactionMs: 400, logs: LOGS };
    expect(buildSessionRecord(play, { ...CONTEXT, mode: "battle" }).mode).toBe("battle");
    expect("mode" in buildSessionRecord(play, { ...CONTEXT, mode: "race" })).toBe(false);
    expect("mode" in buildSessionRecord(play, CONTEXT)).toBe(false);
  });
});
