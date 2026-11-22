import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { MAX_TICK_INTERVALS, chartRange, chartSegments, type ChartBox } from "./chartGeometry";

const BOX: ChartBox = { width: 120, height: 120, left: 10, right: 10, top: 10, bottom: 10 };

describe("chartRange", () => {
  it("下は 0、上はいちばん大きい値に1割足して、目盛りの間の倍数に切り上げる", () => {
    expect(chartRange([40, 72], 20)).toEqual({ min: 0, max: 80, step: 20 });
  });

  it("目盛りが6本を超えるときは、目盛りの間をきりのいい数に広げる（92 WPM なら 20 ではなく 25）", () => {
    expect(chartRange([40, 92], 20)).toEqual({ min: 0, max: 125, step: 25 });
  });

  it("360 WPM の記録でも、目盛りは 0・100・200・300・400 に収まる（本番で文字が重なっていた件）", () => {
    expect(chartRange([300, 360], 20)).toEqual({ min: 0, max: 400, step: 100 });
  });

  it("どんな速さでも、目盛りの間の数は MAX_TICK_INTERVALS 以下で、範囲は目盛りの間で割り切れる", () => {
    for (let top = 1; top <= 2000; top += 7) {
      const scale = chartRange([top / 2, top], 20);
      expect((scale.max - scale.min) / scale.step, String(top)).toBeLessThanOrEqual(MAX_TICK_INTERVALS);
      expect(scale.max % scale.step, String(top)).toBe(0);
      expect(scale.max, String(top)).toBeGreaterThanOrEqual(top);
    }
  });

  it("値が無い、または全部 0 でも、上は step にする（線がつぶれない）", () => {
    expect(chartRange([], 20)).toEqual({ min: 0, max: 20, step: 20 });
    expect(chartRange([0, null], 20)).toEqual({ min: 0, max: 20, step: 20 });
  });

  it("上を決め打ちにすると、下はいちばん小さい値の少し下の、目盛りの間の倍数にする（正確率は 90% 台に集まるため）", () => {
    expect(chartRange([87, 94], 5, 100)).toEqual({ min: 80, max: 100, step: 5 });
    expect(chartRange([50], 20, 100)).toEqual({ min: 40, max: 100, step: 20 });
  });

  it("上を決め打ちにしても、下は 0 より下げず、上から目盛りの間だけは離す。幅が広いときは目盛りの間を広げる", () => {
    expect(chartRange([1], 5, 100)).toEqual({ min: 0, max: 100, step: 20 });
    expect(chartRange([100], 5, 100)).toEqual({ min: 95, max: 100, step: 5 });
    expect(chartRange([], 5, 100)).toEqual({ min: 0, max: 100, step: 20 });
  });

  it("きりのいい数でない step（30）も、そのまま最初の候補にする", () => {
    expect(chartRange([40, 100], 30)).toEqual({ min: 0, max: 120, step: 30 });
  });

  it("fixedMax を割り切れない目盛りの間は使わない（fixedMax 90 なら 20・25 は飛ばし、足りなければ 90 を等分した 18 などを使う）", () => {
    expect(chartRange([0, 90], 5, 90)).toEqual({ min: 0, max: 90, step: 18 });
    for (let lowest = 0; lowest <= 90; lowest += 1) {
      const scale = chartRange([lowest, 90], 5, 90);
      expect(90 % scale.step, String(lowest)).toBe(0);
      expect((90 - scale.min) % scale.step, String(lowest)).toBe(0);
      expect((scale.max - scale.min) / scale.step, String(lowest)).toBeLessThanOrEqual(MAX_TICK_INTERVALS);
    }
  });

  it("正確率の幅が広い人（40%〜100%）でも、目盛りは6本以内", () => {
    for (let lowest = 0; lowest <= 100; lowest += 1) {
      const scale = chartRange([lowest, 100], 5, 100);
      expect((scale.max - scale.min) / scale.step, String(lowest)).toBeLessThanOrEqual(MAX_TICK_INTERVALS);
      expect(scale.min, String(lowest)).toBeLessThanOrEqual(lowest);
      expect((100 - scale.min) % scale.step, String(lowest)).toBe(0);
    }
  });
});

describe("chartSegments", () => {
  it("左端から右端まで等しい間隔で並べ、大きい値ほど上に置く", () => {
    expect(chartSegments([0, 50, 100], { min: 0, max: 100 }, BOX)).toEqual([
      [
        { x: 10, y: 110 },
        { x: 60, y: 60 },
        { x: 110, y: 10 },
      ],
    ]);
  });

  it("null の試合で線を切る", () => {
    const segments = chartSegments([10, null, 30, 40], { min: 0, max: 100 }, BOX);
    expect(segments.map((segment) => segment.length)).toEqual([1, 2]);
  });

  it("1試合だけなら真ん中に置く", () => {
    expect(chartSegments([50], { min: 0, max: 100 }, BOX)).toEqual([[{ x: 60, y: 60 }]]);
  });

  it("範囲の外の値は、端に収める", () => {
    expect(chartSegments([150, -5], { min: 0, max: 100 }, BOX)[0]?.map((point) => point.y)).toEqual([10, 110]);
  });
});
