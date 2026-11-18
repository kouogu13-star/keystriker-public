import { describe, expect, it } from "vitest";
import type { KeystrokeLog, SessionRecordV2 } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { EnglishEngine } from "../engines/english/englishEngine";
import { growingCpuFrom } from "./growingCpu";
import { attributeMissesToNextCorrectKey, loggedExpectedKey } from "./keystrokeLog";
import { buildSessionRecord } from "./sessionRecord";
import { weakKeysFrom } from "./weakKeys";

// 英語の記録の決まり（2026-11-18 おぐこう確定）を確かめる。
// - 苦手キーは「押す場所」で数えるので、大文字も小文字で残す
// - 成長する CPU・苦手キーは、日本語と英語の記録を混ぜて数える
// （Claude Code のレビュー 2df8f32 の「中」: 決めたことをテストが確かめていなかった）

/** 英語エンジンで、押したキーの順に打ち、盤面と同じ決まりで打鍵ログを作る */
function typeEnglish(reading: string, pressed: readonly string[]): KeystrokeLog[] {
  const engine = new EnglishEngine();
  engine.start(reading, reading);
  const logs: KeystrokeLog[] = [];
  pressed.forEach((key, index) => {
    const peeked = engine.peekExpectedKey() ?? "";
    const { isCorrect } = engine.handleKey(key);
    logs.push({
      expectedKey: loggedExpectedKey(peeked, key, isCorrect),
      pressedKey: key,
      isCorrect,
      intervalMs: index === 0 ? null : 100,
      timestamp: 1_000 + index * 100,
    });
  });
  return logs;
}

function record(language: "ja" | "en", expectedCounts: Record<string, number>, missed: readonly string[]): SessionRecordV2 {
  return {
    version: 2,
    id: `${language}-${missed.length}`,
    language,
    topicId: language === "en" ? "en-it-05" : "it-01",
    cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 },
    playedAt: 1_760_000_000_000,
    durationMs: 6_400,
    reactionMs: 400,
    firstKeyCorrect: true,
    correctKeys: 31,
    misses: missed.map((expected) => ({ expected, pressed: "?" })),
    expectedCounts,
  };
}

describe("英語の記録: 大文字も小文字で数える", () => {
  it("loggedExpectedKey は、大文字のお題でも小文字で残す（正しくても、ミスでも）", () => {
    expect(loggedExpectedKey("A", "A", true)).toBe("a");
    expect(loggedExpectedKey("A", "a", false)).toBe("a");
    expect(loggedExpectedKey(" ", " ", true)).toBe(" ");
  });

  it("「API key」で Shift を押し忘れて打ち直しても、記録のキーはすべて小文字", () => {
    // a（Shift の押し忘れ）→ A → P → I → 空白 → k → e → y
    const logs = typeEnglish("API key", ["a", "A", "P", "I", " ", "k", "e", "y"]);
    const built = buildSessionRecord(
      { durationMs: 3_000, reactionMs: 400, logs: attributeMissesToNextCorrectKey(logs) },
      { id: "x", language: "en", topicId: "en-it-05", cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 }, playedAt: 0 },
    );
    expect(built.language).toBe("en");
    expect(built.misses).toEqual([{ expected: "a", pressed: "a" }]);
    expect(Object.keys(built.expectedCounts).every((key) => key === key.toLowerCase())).toBe(true);
    // a は、ミスの1回と正しく押した1回で 2
    expect(built.expectedCounts.a).toBe(2);
  });
});

describe("日本語と英語の記録を混ぜて数える", () => {
  it("苦手キーは、日本語と英語の記録を足し合わせて決める", () => {
    // どちらの記録だけでも、h のミスは候補の条件（ミス2回）に届かない。足すと届く
    const ja = record("ja", { h: 4 }, ["h"]);
    const en = record("en", { h: 4 }, ["h"]);
    expect(weakKeysFrom([ja]).map((weak) => weak.key)).toEqual([]);
    expect(weakKeysFrom([en]).map((weak) => weak.key)).toEqual([]);
    expect(weakKeysFrom([ja, en]).map((weak) => weak.key)).toEqual(["h"]);
  });

  it("成長する CPU は、日本語と英語を合わせて3試合遊ぶと解放される", () => {
    const records = [record("ja", {}, []), record("en", {}, []), record("ja", {}, [])];
    expect(growingCpuFrom(records.slice(0, 2)).ready).toBe(false);
    expect(growingCpuFrom(records).ready).toBe(true);
  });
});
