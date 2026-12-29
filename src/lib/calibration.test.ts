import { describe, expect, it } from "vitest";
import { basicStrokeProgress } from "../engines/japanese/basicStrokes";
import { calibratedPace, CALIBRATION_MAX_WPM, CALIBRATION_MIN_WPM, CALIBRATION_WORDS, pausedMs } from "./calibration";
import { cpuFinishMs } from "./cpuRival";
import { MATCH_WORDS, pickMatchItems } from "./match";
import { TOPICS } from "./topics";

describe("calibratedPace", () => {
  it("打った速さと同じ WPM にする", () => {
    // 最初のキーを除いて 30キーを 12秒 = 30 WPM
    expect(calibratedPace({ elapsedMs: 12_500, reactionMs: 500, correctKeys: 31, firstKeyCorrect: true, pausedMs: 0 })).toEqual({
      wpm: 30,
      reactionMs: 500,
    });
  });

  it("極端な速さは、範囲に収める", () => {
    expect(calibratedPace({ elapsedMs: 6_000_000, reactionMs: 500, correctKeys: 20, firstKeyCorrect: true, pausedMs: 0 })?.wpm).toBe(CALIBRATION_MIN_WPM);
    expect(calibratedPace({ elapsedMs: 600, reactionMs: 100, correctKeys: 40, firstKeyCorrect: true, pausedMs: 0 })?.wpm).toBe(CALIBRATION_MAX_WPM);
  });

  it("出遅れと手が止まった時間は、速さに入れず、CPU の出遅れにする", () => {
    expect(calibratedPace({ elapsedMs: 32_000, reactionMs: 10_000, correctKeys: 31, firstKeyCorrect: true, pausedMs: 10_000 })).toEqual({
      wpm: 30,
      reactionMs: 20_000,
    });
  });

  it("測れなければ null", () => {
    expect(calibratedPace({ elapsedMs: 500, reactionMs: 500, correctKeys: 1, firstKeyCorrect: true, pausedMs: 0 })).toBeNull();
  });
});

describe("pausedMs", () => {
  it("ふだんの間を大きく超えた分だけを数える", () => {
    expect(pausedMs([300, 300, 10_300, 300, 300])).toBe(10_000);
  });

  it("ゆっくり打つ人の、ふだんの間は数えない", () => {
    expect(pausedMs([4_000, 4_500, 3_800, 6_000])).toBe(0);
  });

  it("キーが無ければ 0", () => {
    expect(pausedMs([])).toBe(0);
  });
});

// 遊び全体の決まり（2026-12-29）: 初めて遊ぶ人でも、最初の試合から競り合いになる。
// 前は「ふつう」（45 WPM）と競い、18 WPM の人は CPU のゴールの後に 49秒を1人で打っていた
describe("初めての試合が大差にならない", () => {
  const cases = [3, 10, 18, 40, 100].flatMap((wpm) =>
    [800, 5_000, 30_000].flatMap((reactionMs) => [0, 10_000, 30_000].map((stopMs) => ({ wpm, reactionMs, stopMs }))),
  );
  it.each(cases)("$wpm WPM、出遅れ $reactionMs ミリ秒、途中の停止 $stopMs ミリ秒でも、差は自分のタイムの1割以内", ({ wpm, reactionMs, stopMs }) => {
    const msPerKey = 12_000 / wpm;
    for (let seed = 0; seed < 50; seed += 1) {
      const words = pickMatchItems(TOPICS, seed).map((topic) => basicStrokeProgress(topic.reading).length);
      const keysUntil = (count: number): number => words.slice(0, count).reduce((sum, keys) => sum + keys, 0);
      const finishAt = (keys: number): number => reactionMs + (keys - 1) * msPerKey + stopMs;
      const firstKeys = keysUntil(CALIBRATION_WORDS);
      const intervals = Array.from({ length: firstKeys - 1 }, (_, index) => msPerKey + (index === 5 ? stopMs : 0));
      const pace = calibratedPace({
        elapsedMs: finishAt(firstKeys),
        reactionMs,
        correctKeys: firstKeys,
        firstKeyCorrect: true,
        pausedMs: pausedMs(intervals),
      });
      const total = keysUntil(MATCH_WORDS);
      const cpuMs = pace === null ? 0 : cpuFinishMs(pace, total);
      expect(Math.abs(cpuMs - finishAt(total))).toBeLessThan(finishAt(total) * 0.1);
    }
  });
});
