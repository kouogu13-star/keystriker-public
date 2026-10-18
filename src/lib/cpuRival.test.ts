import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { basicStrokeProgress } from "../engines/japanese/basicStrokes";
import { cpuFinishMs, cpuKanaAt, cpuKeysPerSecond, cpuNextChangeMs, InvalidWpmError } from "./cpuRival";

// 「あん」の基本の打ち方: a・n・n で [1, 1, 2]
const AN: readonly number[] = [1, 1, 2];

describe("cpuKeysPerSecond", () => {
  it("WPM × 5 ÷ 60（60 WPM なら 1秒に5キー）", () => {
    expect(cpuKeysPerSecond(60)).toBe(5);
    expect(cpuKeysPerSecond(45)).toBe(3.75);
  });
});

describe("cpuKanaAt", () => {
  // 60 WPM は 1秒に5キー、つまり 200ミリ秒に1キー

  it("0秒では 0かな", () => {
    expect(cpuKanaAt(0, 60, AN)).toBe(0);
  });

  it("1キー目を打ち終える直前は 0かな、ちょうどで 1かな", () => {
    expect(cpuKanaAt(199, 60, AN)).toBe(0);
    expect(cpuKanaAt(200, 60, AN)).toBe(1);
  });

  it("最後の「ん」は、nn の2キー目を打つまで打ち切らない", () => {
    expect(cpuKanaAt(400, 60, AN)).toBe(1);
    expect(cpuKanaAt(600, 60, AN)).toBe(2);
  });

  it("打ち切った後は、最後のかなで止まる", () => {
    expect(cpuKanaAt(60_000, 60, AN)).toBe(2);
  });

  it("マイナスの時間は 0秒とみなす", () => {
    expect(cpuKanaAt(-500, 60, AN)).toBe(0);
  });

  it("実際のお題でも、ゴールの時刻にちょうど打ち切る", () => {
    const progress = basicStrokeProgress("ぷろぐらみんぐ");
    const finish = cpuFinishMs(45, progress.length);
    expect(cpuKanaAt(finish - 1, 45, progress)).toBeLessThan(7);
    expect(cpuKanaAt(finish, 45, progress)).toBe(7);
  });

  it("速さが 0 以下や数でないなら InvalidWpmError", () => {
    expect(() => cpuKanaAt(100, 0, AN)).toThrow(InvalidWpmError);
    expect(() => cpuKanaAt(100, -10, AN)).toThrow(InvalidWpmError);
    expect(() => cpuKanaAt(100, Number.NaN, AN)).toThrow(InvalidWpmError);
  });
});

describe("cpuNextChangeMs", () => {
  // 60 WPM は 200ミリ秒に1キー。「あん」は a・n・n で [1, 1, 2]

  it("0秒からは、1キー目を打ち終えるまで（200ミリ秒）", () => {
    expect(cpuNextChangeMs(0, 60, AN)).toBe(200);
  });

  it("「ん」の nn の1打目では増えないので、2打目（600ミリ秒）まで待つ", () => {
    expect(cpuNextChangeMs(200, 60, AN)).toBe(400);
    expect(cpuNextChangeMs(450, 60, AN)).toBe(150);
  });

  it("打ち切った後は null（もう動かない）", () => {
    expect(cpuNextChangeMs(600, 60, AN)).toBeNull();
    expect(cpuNextChangeMs(60_000, 60, AN)).toBeNull();
  });

  it("待ってから位置を計算し直すと、必ず次のかなに進んでいる（実際のお題で最後まで）", () => {
    // 画面と同じやり方（待つ → 計算し直す）で、45 WPM の「ぷろぐらみんぐ」を最後まで進める
    const progress = basicStrokeProgress("ぷろぐらみんぐ");
    let elapsed = 0;
    let kana = cpuKanaAt(elapsed, 45, progress);
    const seen: number[] = [kana];
    for (let step = 0; step < 50; step += 1) {
      const wait = cpuNextChangeMs(elapsed, 45, progress);
      if (wait === null) {
        break;
      }
      elapsed += wait;
      const next = cpuKanaAt(elapsed, 45, progress);
      expect(next).toBeGreaterThan(kana);
      kana = next;
      seen.push(kana);
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});

describe("cpuFinishMs", () => {
  it("キー数 ÷ 1秒のキー数（60 WPM で3キーなら 600ミリ秒）", () => {
    expect(cpuFinishMs(60, 3)).toBe(600);
  });

  it("45 WPM で 13キーなら 約3.47秒", () => {
    expect(cpuFinishMs(45, 13)).toBeCloseTo(3466.67, 1);
  });

  it("速さが 0 なら InvalidWpmError", () => {
    expect(() => cpuFinishMs(0, 3)).toThrow(InvalidWpmError);
  });
});
