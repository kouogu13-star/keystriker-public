// ミスの「押すべきだったキー」を、その人の打ち方（そのあと同じ場所で正しく押したキー）で数えることを確かめる（2026-11-13）。
// 本物のエンジンに打たせ、盤面と同じ流れ（loggedExpectedKey → 打ち切った後に attributeMissesToNextCorrectKey）で
// 打鍵ログを作り、記録（buildSessionRecord）と苦手キー（weakKeysFrom）まで通す。
// romajiStyleWeakKeys.test.ts の最後のテストは、ミスを手で { expected: "h" } と書いて足しているので、
// 本当の記録の流れでミスがどう数えられるかは、ここで確かめる
import { describe, expect, it } from "vitest";
import type { KeystrokeLog, SessionRecordV2 } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { JapaneseEngine } from "../engines/japanese/japaneseEngine";
import { attributeMissesToNextCorrectKey, createKeystrokeLog, loggedExpectedKey } from "./keystrokeLog";
import { topMissedKeys } from "./missKeys";
import { buildSessionRecord } from "./sessionRecord";
import { weakKeysFrom } from "./weakKeys";

/** reading を keys の順に打ち、盤面と同じやり方で、打ち切るまでの打鍵ログを作る（直す前の生のログ） */
function rawLogs(reading: string, keys: string): KeystrokeLog[] {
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
  // 打ち切れていなければ、テストの打ち方の書き間違い
  expect(engine.isFinished()).toBe(true);
  return logs;
}

/** 盤面が打ち切ったときと同じく、ミスを直してから記録にする */
function record(reading: string, keys: string, n: number): SessionRecordV2 {
  return buildSessionRecord(
    { durationMs: 5000, reactionMs: 400, logs: attributeMissesToNextCorrectKey(rawLogs(reading, keys)) },
    { id: `r${n}`, language: "ja", topicId: "t", cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 }, playedAt: n },
  );
}

/** テスト用の打鍵ログ1件 */
function log(expectedKey: string, pressedKey: string, isCorrect: boolean): KeystrokeLog {
  return { expectedKey, pressedKey, isCorrect, intervalMs: null, timestamp: 0 };
}

describe("attributeMissesToNextCorrectKey", () => {
  it("ミスの押すべきキーを、そのあと正しく押したキーに直す", () => {
    const logs = [log("s", "s", true), log("i", "j", false), log("h", "h", true), log("i", "i", true)];
    expect(attributeMissesToNextCorrectKey(logs).map((l) => l.expectedKey)).toEqual(["s", "h", "h", "i"]);
  });

  it("続いたミスは、まとめて同じキーに直す", () => {
    const logs = [log("i", "j", false), log("i", "k", false), log("h", "h", true)];
    expect(attributeMissesToNextCorrectKey(logs).map((l) => l.expectedKey)).toEqual(["h", "h", "h"]);
  });

  it("正しいキーのログと、ミス以外の項目は変えない", () => {
    const logs = [log("i", "j", false), log("h", "h", true)];
    const fixed = attributeMissesToNextCorrectKey(logs);
    expect(fixed[1]).toEqual(logs[1]);
    expect(fixed[0]).toEqual({ ...logs[0], expectedKey: "h" });
  });

  it("後ろに正しいキーが無いミスは、そのまま", () => {
    const logs = [log("a", "a", true), log("i", "j", false)];
    expect(attributeMissesToNextCorrectKey(logs).map((l) => l.expectedKey)).toEqual(["a", "i"]);
  });

  it("元の配列は変えない", () => {
    const logs = [log("i", "j", false), log("h", "h", true)];
    attributeMissesToNextCorrectKey(logs);
    expect(logs[0]?.expectedKey).toBe("i");
  });

  it("空なら空", () => {
    expect(attributeMissesToNextCorrectKey([])).toEqual([]);
  });
});

describe("別の打ち方で打つ人の、ミスの数え方（本物のエンジンで打つ）", () => {
  it("shi で打つ人が h のところでミスすると、h のミスとして数える（直す前は i のミスになり、苦手キーが i になった）", () => {
    // 「しししし」を、毎回 h のところで j を押してから打ち直す（s j h i を4回）
    const before = rawLogs("しししし", "sjhisjhisjhisjhi").filter((l) => !l.isCorrect);
    expect(before.every((l) => l.expectedKey === "i")).toBe(true);
    const records = [1, 2, 3].map((n) => record("しししし", "sjhisjhisjhisjhi", n));
    expect(records[0]?.misses.every((miss) => miss.expected === "h")).toBe(true);
    expect(weakKeysFrom(records)).toEqual([{ key: "h", attempts: 12, misses: 12, missRate: 1 }]);
  });

  it("si で打つ人が i のところでミスすると、今までどおり i のミス", () => {
    const records = [1, 2, 3].map((n) => record("しししし", "sjisjisjisji", n));
    expect(weakKeysFrom(records).map((weak) => weak.key)).toEqual(["i"]);
  });

  it("chi で打つ人が h のところでミスすると、h のミス", () => {
    const r = record("ちちちちち", "cjhicjhicjhicjhicjhi", 1);
    expect(weakKeysFrom([r]).map((weak) => weak.key)).toEqual(["h"]);
  });

  it("chi で打つ人が最初の c でミスすると、c のミス（基本の打ち方は t で始まる）", () => {
    const r = record("ちちちちち", "xchixchixchixchixchi", 1);
    expect(r.misses.every((miss) => miss.expected === "c")).toBe(true);
    expect(weakKeysFrom([r]).map((weak) => weak.key)).toEqual(["c"]);
  });

  it("tsu で打つ人が s のところでミスすると、s のミス", () => {
    const r = record("つつつつつ", "tdsutdsutdsutdsutdsu", 1);
    expect(weakKeysFrom([r]).map((weak) => weak.key)).toEqual(["s"]);
  });

  it("ji で打つ人が j でミスすると、j のミス（基本の打ち方は z）", () => {
    const r = record("じじじじじ", "kjikjikjikjikji", 1);
    expect(weakKeysFrom([r]).map((weak) => weak.key)).toEqual(["j"]);
  });

  it("fu で打つ人が f でミスすると、f のミス（基本の打ち方は h）", () => {
    const r = record("ふふふふふ", "gfugfugfugfugfu", 1);
    expect(weakKeysFrom([r]).map((weak) => weak.key)).toEqual(["f"]);
  });

  it("基本の打ち方の人は、ミスの数え方が前と変わらない（かか を k j a k j a で打つ）", () => {
    const raw = rawLogs("かか", "kjakja");
    expect(attributeMissesToNextCorrectKey(raw)).toEqual(raw);
  });

  it("結果の「間違えやすいキー」も、その人の打ち方のキーで数える", () => {
    const fixed = attributeMissesToNextCorrectKey(rawLogs("しし", "sjhisjhi"));
    expect(topMissedKeys(fixed)).toEqual([{ key: "h", count: 2 }]);
  });
});
