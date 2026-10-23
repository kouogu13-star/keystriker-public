import { describe, expect, it } from "vitest";
import type { KeystrokeLog } from "@/types/typing";
import { computeStats, formatOneDecimal } from "./stats";

/** テスト用のログを作る。正解か不正解かを並べるだけで書けるようにする（タイムは外から渡すので、ログの時刻は使わない） */
function logs(entries: readonly boolean[]): KeystrokeLog[] {
  return entries.map((isCorrect, index) => ({
    expectedKey: "a",
    pressedKey: isCorrect ? "a" : "x",
    isCorrect,
    intervalMs: index === 0 ? null : 100,
    timestamp: index * 100,
  }));
}

/** 正解のキーを count 個並べる */
function correctKeys(count: number): KeystrokeLog[] {
  return logs(Array.from({ length: count }, () => true));
}

describe("computeStats", () => {
  it("タイムと反応時間は、外から渡した値（ログの時刻からは出さない）", () => {
    // ログの時刻は 0〜200ミリ秒だが、渡したタイム（4240ミリ秒）と反応時間（450ミリ秒）を使う
    const stats = computeStats(correctKeys(3), 4240, 450);
    expect(stats.elapsedMs).toBe(4240);
    expect(stats.reactionMs).toBe(450);
  });

  it("WPM は打つ速さ: 最初のキーが正しければ1を引き、反応時間を除いた時間で割る", () => {
    // 正しいキー51個、反応 0.4秒、タイム 60.4秒 → (51 − 1) ÷ 5 ÷ (60秒 ÷ 60) = 10
    const stats = computeStats(correctKeys(51), 60_400, 400);
    expect(stats.wpm).toBeCloseTo(10, 10);
  });

  it("最初のキーがミスなら、1を引かない", () => {
    // ミス1つ + 正しいキー50個、反応 0.4秒、タイム 60.4秒 → 50 ÷ 5 ÷ 1 = 10
    const stats = computeStats(logs([false, ...Array.from({ length: 50 }, () => true)]), 60_400, 400);
    expect(stats.wpm).toBeCloseTo(10, 10);
  });

  it("ミス0なら、正確率は 1（100%）", () => {
    const stats = computeStats(correctKeys(10), 1000, 0);
    expect(stats.missKeys).toBe(0);
    expect(stats.accuracy).toBe(1);
  });

  it("ミスがあると、正確率は 正しいキー ÷ 全部のキー", () => {
    const stats = computeStats(logs([true, false, true, true]), 1000, 0);
    expect(stats.totalKeys).toBe(4);
    expect(stats.correctKeys).toBe(3);
    expect(stats.missKeys).toBe(1);
    expect(stats.accuracy).toBe(0.75);
  });

  it("ミスだけなら、正確率は 0、WPM は null（数えるキーが無く、打つ速さが測れない）", () => {
    const stats = computeStats(logs([false, false]), 500, 100);
    expect(stats.correctKeys).toBe(0);
    expect(stats.accuracy).toBe(0);
    expect(stats.wpm).toBeNull();
  });

  it("タイムが 0 なら、WPM は null（0で割らない）", () => {
    const stats = computeStats(correctKeys(1), 0, 0);
    expect(stats.elapsedMs).toBe(0);
    expect(stats.wpm).toBeNull();
    expect(stats.accuracy).toBe(1);
  });

  it("0打なら、正確率も WPM も null で、落ちない", () => {
    const stats = computeStats([], 0, 0);
    expect(stats).toEqual({
      elapsedMs: 0,
      reactionMs: 0,
      totalKeys: 0,
      correctKeys: 0,
      missKeys: 0,
      accuracy: null,
      wpm: null,
    });
  });

  it("マイナスや数でないタイムは 0 として扱い、WPM は null", () => {
    expect(computeStats(correctKeys(3), -500, 0)).toMatchObject({ elapsedMs: 0, wpm: null });
    expect(computeStats(correctKeys(3), Number.NaN, 0)).toMatchObject({ elapsedMs: 0, wpm: null });
  });

  it("反応時間は 0 からタイムまでの間に収める（マイナス・数でない値は 0、タイムより長ければタイム）", () => {
    expect(computeStats(correctKeys(3), 1000, -5).reactionMs).toBe(0);
    expect(computeStats(correctKeys(3), 1000, Number.NaN).reactionMs).toBe(0);
    expect(computeStats(correctKeys(3), 1000, 5000)).toMatchObject({ reactionMs: 1000, wpm: null });
  });
});

describe("formatOneDecimal", () => {
  it("小数1桁にそろえる", () => {
    expect(formatOneDecimal(12, "—")).toBe("12.0");
    expect(formatOneDecimal(3.14159, "—")).toBe("3.1");
  });

  it("境目は四捨五入する（toFixed だけだと 1.45 が 1.4 になるのを防ぐ）", () => {
    expect(formatOneDecimal(1.45, "—")).toBe("1.5");
    expect(formatOneDecimal(98.25, "—")).toBe("98.3");
    expect(formatOneDecimal(99.95, "—")).toBe("100.0");
  });

  it("null のときは、渡した記号を返す", () => {
    expect(formatOneDecimal(null, "—")).toBe("—");
  });

  it("無限大や NaN も、記号にする（壊れた数を画面に出さない）", () => {
    expect(formatOneDecimal(Number.POSITIVE_INFINITY, "—")).toBe("—");
    expect(formatOneDecimal(Number.NaN, "—")).toBe("—");
  });

  it("0 は 0.0 と出す（null とは区別する）", () => {
    expect(formatOneDecimal(0, "—")).toBe("0.0");
  });
});
