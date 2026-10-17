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
  it("タイムは、外から渡した値（ログの時刻からは出さない）", () => {
    // ログの時刻は 0〜200ミリ秒だが、渡したタイム（4240ミリ秒）を使う
    const stats = computeStats(correctKeys(3), 4240);
    expect(stats.elapsedMs).toBe(4240);
  });

  it("WPM は、正しいキー数 ÷ 5 ÷ 経過分", () => {
    // 正しいキー51個で、ちょうど60秒 → 51 / 5 / 1 = 10.2
    const stats = computeStats(correctKeys(51), 60_000);
    expect(stats.wpm).toBeCloseTo(10.2, 10);
  });

  it("ミス0なら、正確率は 1（100%）", () => {
    const stats = computeStats(correctKeys(10), 1000);
    expect(stats.missKeys).toBe(0);
    expect(stats.accuracy).toBe(1);
  });

  it("ミスがあると、正確率は 正しいキー ÷ 全部のキー", () => {
    const stats = computeStats(logs([true, false, true, true]), 1000);
    expect(stats.totalKeys).toBe(4);
    expect(stats.correctKeys).toBe(3);
    expect(stats.missKeys).toBe(1);
    expect(stats.accuracy).toBe(0.75);
  });

  it("ミスだけなら、正確率は 0、WPM も 0", () => {
    const stats = computeStats(logs([false, false]), 500);
    expect(stats.correctKeys).toBe(0);
    expect(stats.accuracy).toBe(0);
    expect(stats.wpm).toBe(0);
  });

  it("タイムが 0 なら、WPM は null（0で割らない）", () => {
    const stats = computeStats(correctKeys(1), 0);
    expect(stats.elapsedMs).toBe(0);
    expect(stats.wpm).toBeNull();
    expect(stats.accuracy).toBe(1);
  });

  it("0打なら、正確率も WPM も null で、落ちない", () => {
    const stats = computeStats([], 0);
    expect(stats).toEqual({ elapsedMs: 0, totalKeys: 0, correctKeys: 0, missKeys: 0, accuracy: null, wpm: null });
  });

  it("マイナスや数でないタイムは 0 として扱い、WPM は null", () => {
    expect(computeStats(correctKeys(3), -500)).toMatchObject({ elapsedMs: 0, wpm: null });
    expect(computeStats(correctKeys(3), Number.NaN)).toMatchObject({ elapsedMs: 0, wpm: null });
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
