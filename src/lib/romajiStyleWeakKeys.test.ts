// shi・chi・tsu などの別の打ち方で打つ人でも、苦手キーの数え方がずれないことを確かめる（2026-11-13）。
// 本物のエンジンに打たせて打鍵ログを作り、記録（buildSessionRecord）の数え方と、苦手キー（weakKeysFrom）まで通す。
import { describe, expect, it } from "vitest";
import { JapaneseEngine } from "../engines/japanese/japaneseEngine";
import { createKeystrokeLog, loggedExpectedKey } from "./keystrokeLog";
import { buildSessionRecord } from "./sessionRecord";
import { weakKeysFrom } from "./weakKeys";
import type { KeystrokeLog } from "@/types/typing";

/** reading を keys の順に打ち、盤面と同じやり方で打鍵ログを作る */
function typeLogs(reading: string, keys: string): KeystrokeLog[] {
  const engine = new JapaneseEngine();
  engine.start(reading, reading);
  const logs: KeystrokeLog[] = [];
  let time = 1000;
  for (const key of keys) {
    const peeked = engine.peekExpectedKey();
    const result = engine.handleKey(key);
    if (peeked !== null) {
      logs.push(
        createKeystrokeLog(
          { expectedKey: loggedExpectedKey(peeked, key, result.isCorrect), pressedKey: key, isCorrect: result.isCorrect, timestamp: time },
          logs[logs.length - 1] ?? null,
        ),
      );
    }
    time += 100;
  }
  expect(engine.isFinished()).toBe(true);
  return logs;
}

function counts(reading: string, keys: string): Record<string, number> {
  const record = buildSessionRecord(
    { durationMs: 5000, reactionMs: 400, logs: typeLogs(reading, keys) },
    { id: "t", language: "ja", topicId: "t", cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 }, playedAt: 0 },
  );
  return { ...record.expectedCounts };
}

describe("loggedExpectedKey", () => {
  it("正しく押したときは、実際に押したキー（小文字）", () => {
    expect(loggedExpectedKey("i", "h", true)).toBe("h");
    expect(loggedExpectedKey("a", "A", true)).toBe("a");
  });

  it("ミスしたときは、その時点で押すべきだったキー（基本の打ち方）", () => {
    expect(loggedExpectedKey("i", "q", false)).toBe("i");
  });
});

describe("別の打ち方で打つ人の、押したキーの数え方", () => {
  it("「しか」を shika で打つと、h が数えられ、i は1回だけ", () => {
    expect(counts("しか", "shika")).toEqual({ s: 1, h: 1, i: 1, k: 1, a: 1 });
  });

  it("「ちつふじ」を chitsufuji で打つと、c・h・s・f・j が数えられる", () => {
    expect(counts("ちつふじ", "chitsufuji")).toEqual({ c: 1, h: 1, i: 2, t: 1, s: 1, u: 2, f: 1, j: 1 });
  });

  it("基本の打ち方（sika）で打つ人の数え方は、前と変わらない", () => {
    expect(counts("しか", "sika")).toEqual({ s: 1, i: 1, k: 1, a: 1 });
  });

  it("shi で打つ人が h でミスし続けると、苦手キーに h が出る（前は h が数えられず、出なかった）", () => {
    // 「し」を shi で打つつもりで、h のところで毎回 j を押してしまう。打ち直して shi で打ち切る
    const record = (n: number) =>
      buildSessionRecord(
        { durationMs: 5000, reactionMs: 400, logs: typeLogs("しししし", "shishishishi") },
        { id: `r${n}`, language: "ja", topicId: "t", cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 }, playedAt: n },
      );
    // ミスは、打った回数とは別に、記録の misses に足す（盤面では、ミスのキーもログに入る）
    const withMisses = [1, 2, 3].map((n) => {
      const r = record(n);
      return { ...r, misses: [{ expected: "h", pressed: "j" }, { expected: "h", pressed: "j" }], expectedCounts: { ...r.expectedCounts, h: (r.expectedCounts.h ?? 0) + 2 } };
    });
    expect(weakKeysFrom(withMisses).map((weak) => weak.key)).toContain("h");
  });
});
