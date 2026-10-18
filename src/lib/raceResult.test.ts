import { describe, expect, it } from "vitest";
import { fromEventTime } from "./raceClock";
import { formatTenths, msToTenths, raceResult } from "./raceResult";

/** 0 の時刻を 1000ミリ秒にして、自分のタイムが playerMs、CPU のタイムが cpuMs の勝負を作る */
function race(playerMs: number, cpuMs: number) {
  return raceResult(fromEventTime(1000), fromEventTime(1000 + playerMs), cpuMs);
}

describe("raceResult", () => {
  it("4.24秒と3.46秒は「4.2 秒 / 3.5 秒」で、差は丸めた値どうしの 0.7 秒（小数のまま引いた 0.8 にしない）", () => {
    const result = race(4240, 3460);
    expect(result.playerTenths).toBe(42);
    expect(result.cpuTenths).toBe(35);
    expect(result.gapTenths).toBe(7);
    expect(formatTenths(result.gapTenths)).toBe("0.7");
    expect(result.outcome).toBe("loseClose");
  });

  it("5.3秒と3.3秒の差は、ちょうど 2.0 秒で「2秒以上」の負け（小数のまま引くと 1.9999… になる）", () => {
    const result = race(5300, 3300);
    expect(result.gapTenths).toBe(20);
    expect(formatTenths(result.gapTenths)).toBe("2.0");
    expect(result.outcome).toBe("loseFar");
  });

  it("差が 1.9 秒なら、まだ「惜しい」の負け", () => {
    expect(race(5200, 3300).outcome).toBe("loseClose");
  });

  it("CPU より速ければ勝ち。差は正の数", () => {
    const result = race(3000, 3470);
    expect(result.outcome).toBe("win");
    expect(result.gapTenths).toBe(5);
  });

  it("丸めて同じなら同着（4.24秒と4.19秒は、どちらも 4.2 秒）", () => {
    const result = race(4240, 4190);
    expect(result.outcome).toBe("draw");
    expect(result.gapTenths).toBe(0);
  });

  it("Date.now() の値を渡すと型エラーになる（時計を混ぜない）", () => {
    // @ts-expect-error Date.now() は PerfMs ではない
    const mixed = raceResult(Date.now(), fromEventTime(0), 3000);
    expect(mixed.outcome).toBeDefined();
  });
});

describe("msToTenths", () => {
  it("0.1秒単位に四捨五入する", () => {
    expect(msToTenths(4240)).toBe(42);
    expect(msToTenths(3460)).toBe(35);
    expect(msToTenths(3450)).toBe(35);
    expect(msToTenths(3449)).toBe(34);
  });

  it("マイナスや数でない値は 0", () => {
    expect(msToTenths(-500)).toBe(0);
    expect(msToTenths(Number.NaN)).toBe(0);
  });
});

describe("formatTenths", () => {
  it("小数1桁の文字にする", () => {
    expect(formatTenths(42)).toBe("4.2");
    expect(formatTenths(7)).toBe("0.7");
    expect(formatTenths(0)).toBe("0.0");
    expect(formatTenths(123)).toBe("12.3");
  });
});
