import { describe, expect, it } from "vitest";
import type { KeystrokeLog } from "@/types/typing";
import { computeStats, formatOneDecimal } from "./stats";

/** テスト用のログを作る。[時刻ms, 正解か] の組を並べるだけで書けるようにする */
function logs(entries: readonly (readonly [number, boolean])[]): KeystrokeLog[] {
  return entries.map(([timestamp, isCorrect], index) => ({
    expectedKey: "a",
    pressedKey: isCorrect ? "a" : "x",
    isCorrect,
    intervalMs: index === 0 ? null : timestamp - (entries[index - 1]?.[0] ?? timestamp),
    timestamp,
  }));
}

/** 正解のキーを、一定の間隔で count 個並べる */
function correctKeys(count: number, intervalMs: number): KeystrokeLog[] {
  return logs(Array.from({ length: count }, (_, i) => [i * intervalMs, true] as const));
}

describe("computeStats", () => {
  it("タイムは「最後の1打 − 最初の1打」", () => {
    const stats = computeStats(logs([[1000, true], [1500, true], [4000, true]]));
    expect(stats.elapsedMs).toBe(3000);
  });

  it("WPM は、正しいキー数 ÷ 5 ÷ 経過分", () => {
    // 51打で、最初から最後までちょうど60秒。正しいキーは51 → 51 / 5 / 1 = 10.2
    const stats = computeStats(correctKeys(51, 1200));
    expect(stats.elapsedMs).toBe(60_000);
    expect(stats.wpm).toBeCloseTo(10.2, 10);
  });

  it("ミス0なら、正確率は 1（100%）", () => {
    const stats = computeStats(correctKeys(10, 100));
    expect(stats.missKeys).toBe(0);
    expect(stats.accuracy).toBe(1);
  });

  it("ミスがあると、正確率は 正しいキー ÷ 全部のキー", () => {
    const stats = computeStats(logs([[0, true], [100, false], [200, true], [300, true]]));
    expect(stats.totalKeys).toBe(4);
    expect(stats.correctKeys).toBe(3);
    expect(stats.missKeys).toBe(1);
    expect(stats.accuracy).toBe(0.75);
  });

  it("ミスだけなら、正確率は 0、WPM も 0", () => {
    const stats = computeStats(logs([[0, false], [500, false]]));
    expect(stats.correctKeys).toBe(0);
    expect(stats.accuracy).toBe(0);
    expect(stats.wpm).toBe(0);
  });

  it("1打だけなら、タイムは 0 で、WPM は null（0で割らない）", () => {
    const stats = computeStats(logs([[1234, true]]));
    expect(stats.elapsedMs).toBe(0);
    expect(stats.wpm).toBeNull();
    expect(stats.accuracy).toBe(1);
  });

  it("同じ時刻の打鍵だけなら、タイム 0 で WPM は null", () => {
    const stats = computeStats(logs([[500, true], [500, true]]));
    expect(stats.wpm).toBeNull();
  });

  it("0打なら、正確率も WPM も null で、落ちない", () => {
    const stats = computeStats([]);
    expect(stats).toEqual({ elapsedMs: 0, totalKeys: 0, correctKeys: 0, missKeys: 0, accuracy: null, wpm: null });
  });

  it("時計が戻っても、タイムはマイナスにならない", () => {
    const stats = computeStats(logs([[1000, true], [500, true]]));
    expect(stats.elapsedMs).toBe(0);
    expect(stats.wpm).toBeNull();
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
