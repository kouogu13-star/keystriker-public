import { describe, expect, it } from "vitest";
import type { KeystrokeLog, SessionRecordV2 } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { EnglishEngine } from "../engines/english/englishEngine";
import { JapaneseEngine } from "../engines/japanese/japaneseEngine";
import { attributeMissesToNextCorrectKey, loggedExpectedKey } from "./keystrokeLog";
import { countShiftMisses, isShiftMiss, topMissedKeys } from "./missKeys";
import { keyMissRate } from "./progress";
import { weakKeysFrom } from "./weakKeys";

function log(expectedKey: string, pressedKey: string, isCorrect: boolean): KeystrokeLog {
  return { expectedKey, pressedKey, isCorrect, intervalMs: null, timestamp: 0 };
}

/** エンジンで押したキーの順に打ち、盤面と同じ決まりで打鍵ログを作って、ミスを付け直す */
function play(engine: EnglishEngine | JapaneseEngine, reading: string, pressed: readonly string[]): KeystrokeLog[] {
  engine.start(reading, reading);
  const logs = pressed.map((key) => {
    const peeked = engine.peekExpectedKey() ?? "";
    const { isCorrect } = engine.handleKey(key);
    return log(loggedExpectedKey(peeked, key, isCorrect), key, isCorrect);
  });
  return attributeMissesToNextCorrectKey(logs);
}

describe("Shift の押し間違い", () => {
  it("大文字のところで Shift を押し忘れた（押すべき a・押した a のミス）", () => {
    expect(isShiftMiss(log("a", "a", false))).toBe(true);
  });

  it("小文字のところで Shift を余計に押した（押すべき a・押した A のミス）", () => {
    expect(isShiftMiss(log("a", "A", false))).toBe(true);
  });

  it("ふつうのミス・正しいキー・英字でないキーは、Shift の押し間違いではない", () => {
    expect(isShiftMiss(log("a", "s", false))).toBe(false);
    expect(isShiftMiss(log("a", "a", true))).toBe(false);
    expect(isShiftMiss(log("-", "-", false))).toBe(false);
  });

  it("英語の「API key」で Shift を押し忘れると、間違えやすいキーには出さず、Shift の押し間違い 1回として数える", () => {
    const logs = play(new EnglishEngine(), "API key", ["a", "A", "P", "I", " ", "k", "e", "y"]);
    expect(countShiftMisses(logs)).toBe(1);
    expect(topMissedKeys(logs)).toEqual([]);
  });

  it("Shift の押し間違いと、ふつうのミスが混ざっても、ふつうのミスは今までどおり数える", () => {
    const logs = play(new EnglishEngine(), "Go", ["g", "G", "p", "o"]);
    expect(countShiftMisses(logs)).toBe(1);
    expect(topMissedKeys(logs)).toEqual([{ key: "o", count: 1 }]);
  });

  it("日本語では起きない（大文字を押しても正しいので、ミスにならない）", () => {
    const logs = play(new JapaneseEngine(), "か", ["K", "a"]);
    expect(logs.every((entry) => entry.isCorrect)).toBe(true);
    expect(countShiftMisses(logs)).toBe(0);
  });
});

describe("苦手キーにも、Shift の押し間違いは数えない（2026-11-18 おぐこう確定）", () => {
  /** 版2の記録。a が5回出て、ミスのうち Shift の押し間違い（pressed が a / A）と、ふつうのミス（pressed が s）を混ぜる */
  function record(shiftSlips: number, normalMisses: number): SessionRecordV2 {
    const misses = [
      ...Array.from({ length: shiftSlips }, (_, index) => ({ expected: "a", pressed: index % 2 === 0 ? "a" : "A" })),
      ...Array.from({ length: normalMisses }, () => ({ expected: "a", pressed: "s" })),
    ];
    return {
      version: 2,
      id: "x",
      language: "en",
      topicId: "en-it-05",
      cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 },
      playedAt: 1_760_000_000_000,
      durationMs: 6_400,
      reactionMs: 400,
      firstKeyCorrect: true,
      correctKeys: 31,
      misses,
      // 押すべきだった回数には、打ち直しの分（ミスの数）も入る
      expectedCounts: { a: 5 + misses.length },
    };
  }

  it("Shift の押し間違いだけなら、a は苦手キーにならない", () => {
    expect(weakKeysFrom([record(3, 0), record(3, 0)])).toEqual([]);
  });

  it("ふつうのミスは今までどおり数え、打った回数からは Shift の打ち直しの分も引く", () => {
    // 2試合で a は 10回出た。ふつうのミス 2回 → ミス率 0.2。Shift の押し間違い 4回はミスにも打った回数にも入らない
    const weak = weakKeysFrom([record(2, 1), record(2, 1)]);
    expect(weak).toEqual([{ key: "a", attempts: 10, misses: 2, missRate: 0.2 }]);
  });

  it("RECORD 画面のミス率（keyMissRate）も、同じ数え方になる", () => {
    const records = [record(2, 1), record(2, 1)];
    expect(keyMissRate(records, "a")).toBeCloseTo(0.2);
  });
});
