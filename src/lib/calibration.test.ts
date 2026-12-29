import { describe, expect, it } from "vitest";
import { basicStrokeProgress } from "../engines/japanese/basicStrokes";
import { calibratedPace, CALIBRATION_MAX_REACTION_MS, CALIBRATION_MAX_WPM, CALIBRATION_MIN_WPM, CALIBRATION_WORDS } from "./calibration";
import { cpuFinishMs } from "./cpuRival";
import { MATCH_WORDS, pickMatchItems } from "./match";
import { TOPICS } from "./topics";

describe("calibratedPace", () => {
  it("打った速さと同じ WPM にする", () => {
    // 最初のキーを除いて 30キーを 12秒 = 30 WPM
    expect(calibratedPace({ elapsedMs: 12_500, reactionMs: 500, correctKeys: 31, firstKeyCorrect: true })).toEqual({
      wpm: 30,
      reactionMs: 500,
    });
  });

  it("極端な速さと、長すぎる反応時間は、範囲に収める", () => {
    expect(calibratedPace({ elapsedMs: 600_000, reactionMs: 5_000, correctKeys: 20, firstKeyCorrect: true })).toEqual({
      wpm: CALIBRATION_MIN_WPM,
      reactionMs: CALIBRATION_MAX_REACTION_MS,
    });
    expect(calibratedPace({ elapsedMs: 600, reactionMs: 100, correctKeys: 40, firstKeyCorrect: true })?.wpm).toBe(CALIBRATION_MAX_WPM);
  });

  it("測れなければ null", () => {
    expect(calibratedPace({ elapsedMs: 500, reactionMs: 500, correctKeys: 1, firstKeyCorrect: true })).toBeNull();
  });
});

// 遊び全体の決まり（2026-12-29）: 初めて遊ぶ人でも、最初の試合から競り合いになる。
// 前は「ふつう」（45 WPM）と競い、18 WPM の人は CPU のゴールの後に 49秒を1人で打っていた
describe("初めての試合が大差にならない", () => {
  it.each([10, 18, 30, 60, 100])("%i WPM で一定に打つ人と CPU の差は、自分のタイムの1割に収まる", (wpm) => {
    const msPerKey = 12_000 / wpm;
    for (let seed = 0; seed < 50; seed += 1) {
      const words = pickMatchItems(TOPICS, seed).map((topic) => basicStrokeProgress(topic.reading).length);
      const keysUntil = (count: number): number => words.slice(0, count).reduce((sum, keys) => sum + keys, 0);
      const finishAt = (keys: number): number => 800 + (keys - 1) * msPerKey;
      const firstKeys = keysUntil(CALIBRATION_WORDS);
      const pace = calibratedPace({ elapsedMs: finishAt(firstKeys), reactionMs: 800, correctKeys: firstKeys, firstKeyCorrect: true });
      expect(pace).not.toBeNull();
      if (pace !== null) {
        const total = keysUntil(MATCH_WORDS);
        expect(Math.abs(cpuFinishMs(pace, total) - finishAt(total))).toBeLessThan(finishAt(total) * 0.1);
      }
    }
  });
});
