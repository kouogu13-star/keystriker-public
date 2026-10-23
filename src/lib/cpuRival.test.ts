import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { basicStrokeProgress } from "../engines/japanese/basicStrokes";
import {
  cpuFinishMs,
  cpuKanaAt,
  cpuKeysPerSecond,
  cpuNextChangeMs,
  InvalidReactionError,
  InvalidWpmError,
  type CpuPace,
} from "./cpuRival";
import { CPU_REACTION_MS } from "./cpuSpeed";

// 「あん」の基本の打ち方: a・n・n で [1, 1, 2]
const AN: readonly number[] = [1, 1, 2];
// CPU の反応時間。値を変えてもテストが通るよう、決め打ちの数ではなく定数から足す
const R = CPU_REACTION_MS;
// 60 WPM は 1秒に5キー、つまり 200ミリ秒に1キー。反応時間 R に1キー目、R + 200 に2キー目、R + 400 に3キー目
const PACE_60: CpuPace = { wpm: 60, reactionMs: R };
const PACE_45: CpuPace = { wpm: 45, reactionMs: R };

describe("cpuKeysPerSecond", () => {
  it("WPM × 5 ÷ 60（60 WPM なら 1秒に5キー）", () => {
    expect(cpuKeysPerSecond(60)).toBe(5);
    expect(cpuKeysPerSecond(45)).toBe(3.75);
  });
});

describe("cpuKanaAt", () => {
  it("0秒では 0かな", () => {
    expect(cpuKanaAt(0, PACE_60, AN)).toBe(0);
  });

  it("反応時間の直前までは、まだ1キーも押していない（0かな）", () => {
    expect(cpuKanaAt(R - 1, PACE_60, AN)).toBe(0);
  });

  it("反応時間ちょうどに1キー目を押す（a で 1かな）", () => {
    expect(cpuKanaAt(R, PACE_60, AN)).toBe(1);
    expect(cpuKanaAt(R + 199, PACE_60, AN)).toBe(1);
  });

  it("最後の「ん」は、nn の2キー目（3キー目）を押すまで打ち切らない", () => {
    expect(cpuKanaAt(R + 200, PACE_60, AN)).toBe(1);
    expect(cpuKanaAt(R + 399, PACE_60, AN)).toBe(1);
    expect(cpuKanaAt(R + 400, PACE_60, AN)).toBe(2);
  });

  it("打ち切った後は、最後のかなで止まる", () => {
    expect(cpuKanaAt(60_000, PACE_60, AN)).toBe(2);
  });

  it("マイナスの時間は 0かな", () => {
    expect(cpuKanaAt(-500, PACE_60, AN)).toBe(0);
  });

  it("反応時間 0 なら、0 ちょうどに1キー目を押す", () => {
    expect(cpuKanaAt(0, { wpm: 60, reactionMs: 0 }, AN)).toBe(1);
  });

  it("実際のお題でも、ゴールの時刻にちょうど打ち切る", () => {
    const progress = basicStrokeProgress("ぷろぐらみんぐ");
    const finish = cpuFinishMs(PACE_45, progress.length);
    expect(cpuKanaAt(finish - 1, PACE_45, progress)).toBeLessThan(7);
    expect(cpuKanaAt(finish, PACE_45, progress)).toBe(7);
  });

  it("成長する CPU の値（整数でない反応時間・速さでも）、ゴールの時刻にちょうど打ち切る", () => {
    const progress = basicStrokeProgress("ばすけっとぼーる");
    const pace: CpuPace = { wpm: 53, reactionMs: 500 };
    const finish = cpuFinishMs(pace, progress.length);
    expect(cpuKanaAt(finish - 1, pace, progress)).toBeLessThan(8);
    expect(cpuKanaAt(finish, pace, progress)).toBe(8);
  });

  it("速さが 0 以下や数でないなら InvalidWpmError", () => {
    expect(() => cpuKanaAt(100, { wpm: 0, reactionMs: R }, AN)).toThrow(InvalidWpmError);
    expect(() => cpuKanaAt(100, { wpm: -10, reactionMs: R }, AN)).toThrow(InvalidWpmError);
    expect(() => cpuKanaAt(100, { wpm: Number.NaN, reactionMs: R }, AN)).toThrow(InvalidWpmError);
  });

  it("反応時間がマイナスや数でないなら InvalidReactionError", () => {
    expect(() => cpuKanaAt(100, { wpm: 60, reactionMs: -1 }, AN)).toThrow(InvalidReactionError);
    expect(() => cpuKanaAt(100, { wpm: 60, reactionMs: Number.NaN }, AN)).toThrow(InvalidReactionError);
  });
});

describe("cpuNextChangeMs", () => {
  it("0秒からは、反応時間（1キー目を押す時刻）まで", () => {
    expect(cpuNextChangeMs(0, PACE_60, AN)).toBe(R);
  });

  it("反応時間の途中からなら、その残り", () => {
    expect(cpuNextChangeMs(R - 100, PACE_60, AN)).toBe(100);
  });

  it("「ん」の nn の1打目（2キー目）では増えないので、3キー目（R + 400）まで待つ", () => {
    expect(cpuNextChangeMs(R, PACE_60, AN)).toBe(400);
    expect(cpuNextChangeMs(R + 250, PACE_60, AN)).toBe(150);
  });

  it("打ち切った後は null（もう動かない）", () => {
    expect(cpuNextChangeMs(R + 400, PACE_60, AN)).toBeNull();
    expect(cpuNextChangeMs(60_000, PACE_60, AN)).toBeNull();
  });

  it("待ってから位置を計算し直すと、必ず次のかなに進んでいる（実際のお題で最後まで）", () => {
    // 画面と同じやり方（待つ → 計算し直す）で、45 WPM の「ぷろぐらみんぐ」を最後まで進める
    const progress = basicStrokeProgress("ぷろぐらみんぐ");
    let elapsed = 0;
    let kana = cpuKanaAt(elapsed, PACE_45, progress);
    const seen: number[] = [kana];
    for (let step = 0; step < 50; step += 1) {
      const wait = cpuNextChangeMs(elapsed, PACE_45, progress);
      if (wait === null) {
        break;
      }
      elapsed += wait;
      const next = cpuKanaAt(elapsed, PACE_45, progress);
      expect(next).toBeGreaterThan(kana);
      kana = next;
      seen.push(kana);
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});

describe("cpuFinishMs", () => {
  it("反応時間 + (キー数 − 1) × 1キーの時間（60 WPM で3キーなら 反応時間 + 400ミリ秒）", () => {
    expect(cpuFinishMs(PACE_60, 3)).toBe(R + 400);
  });

  it("45 WPM で 13キーなら 反応時間 + 12キー分（3.2秒）", () => {
    expect(cpuFinishMs(PACE_45, 13)).toBeCloseTo(R + 3200, 6);
  });

  it("固定の速さ（反応 0.4秒）の「ふつう」で「プログラミング」（13キー）は 3.6秒", () => {
    expect(CPU_REACTION_MS).toBe(400);
    expect(cpuFinishMs(PACE_45, 13)).toBeCloseTo(3600, 6);
  });

  it("1キーだけなら、反応時間ちょうど", () => {
    expect(cpuFinishMs(PACE_60, 1)).toBe(R);
  });

  it("速さが 0 なら InvalidWpmError、反応時間がマイナスなら InvalidReactionError", () => {
    expect(() => cpuFinishMs({ wpm: 0, reactionMs: R }, 3)).toThrow(InvalidWpmError);
    expect(() => cpuFinishMs({ wpm: 60, reactionMs: -1 }, 3)).toThrow(InvalidReactionError);
  });
});
