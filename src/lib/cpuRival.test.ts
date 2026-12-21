import { describe, expect, it } from "vitest";
import { HEAVY_TEST_TIMEOUT_MS } from "./testTimeouts";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { basicStrokeProgress } from "../engines/japanese/basicStrokes";
import {
  cpuFinishMs,
  cpuKanaAt,
  cpuKeysPerSecond,
  cpuNextChangeMs,
  InvalidReactionError,
  InvalidWpmError,
  isCpuStunnedAt,
  stunEndsInMs,
  stunIntervals,
  totalStunMs,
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

// 普段は1件 0.2秒ほどだが、2026-12-20 に PCが一時的に止まったとき、答えは正しいまま 5秒の時間切れで落ちた。
// 中身は変えず、このまとまりだけ時間の上限を延ばす
describe("CPU が止まる（C2 弱点）", { timeout: HEAVY_TEST_TIMEOUT_MS }, () => {
  // 60 WPM・反応 0.4秒の CPU は、「あん」（a・n・n）を 400・600・800ミリ秒に押す。止まらなければタイムは 800

  it("止まる区間: 打った時刻から 200ミリ秒", () => {
    expect(stunIntervals([1000], 200)).toEqual([{ startMs: 1000, endMs: 1200 }]);
  });

  it("止まっている途中にまた打ったら、その時点から延ばし直す（1000 と 1100 → 1000〜1300。足して 400 にしない）", () => {
    expect(stunIntervals([1000, 1100], 200)).toEqual([{ startMs: 1000, endMs: 1300 }]);
  });

  it("止まり終わったちょうどその時に打っても、1つの区間につなげる", () => {
    expect(stunIntervals([1000, 1200], 200)).toEqual([{ startMs: 1000, endMs: 1400 }]);
  });

  it("離れていれば別の区間。順番がばらばらでも並べ直す", () => {
    expect(stunIntervals([2000, 1000], 200)).toEqual([
      { startMs: 1000, endMs: 1200 },
      { startMs: 2000, endMs: 2200 },
    ]);
    expect(stunIntervals([], 200)).toEqual([]);
  });

  describe("1試合のひるみの合計に上限（2026-11-07）", () => {
    it("合計が上限に届いたら、その先の区間は捨てる（200 × 6回、上限 1000 → 5回分）", () => {
      const stuns = stunIntervals([1000, 2000, 3000, 4000, 5000, 6000], 200, 1000);
      expect(stuns).toHaveLength(5);
      expect(totalStunMs(stuns)).toBe(1000);
      expect(stuns[4]).toEqual({ startMs: 5000, endMs: 5200 });
    });

    it("上限をまたぐ区間は、残りの分だけに切り詰める", () => {
      // 900 まで使ったあと、200 の区間は 100 だけ止まる
      const stuns = stunIntervals([1000, 2000, 3000, 4000, 5000], 200, 900);
      expect(stuns[4]).toEqual({ startMs: 5000, endMs: 5100 });
      expect(totalStunMs(stuns)).toBe(900);
    });

    it("つながった区間（延ばし直し）も、合計の長さで数える", () => {
      // 1000〜1300（300）＋ 2000〜2200 のうち 100 → 合計 400
      expect(stunIntervals([1000, 1100, 2000], 200, 400)).toEqual([
        { startMs: 1000, endMs: 1300 },
        { startMs: 2000, endMs: 2100 },
      ]);
    });

    it("上限に届いた後に打っても、それまでの区間は変わらない（後から過去が書き換わらない）", () => {
      const before = stunIntervals([1000, 2000], 200, 400);
      const after = stunIntervals([1000, 2000, 3000], 200, 400);
      expect(after).toEqual(before);
      expect(totalStunMs(after)).toBe(totalStunMs(before));
    });

    it("上限を省略すると、今までどおり上限なし", () => {
      const starts = Array.from({ length: 15 }, (_, i) => 1000 * (i + 1));
      expect(totalStunMs(stunIntervals(starts, 200))).toBe(3000);
    });

    it("打った時刻が小数でも、5回で合計がちょうど上限になり、6回目で増えない（公開前レビュー 3-1 の再発防止）", () => {
      // 丸める前は、(start + 200) - start が 200 ちょうどにならず、5回の合計が 999.9999999999991 になることがあった。
      // 小数のある時刻を 2000 通り作って確かめる（レビューで外れたのは 105 通り）
      for (let i = 0; i < 2000; i += 1) {
        const base = 1234.567 + i * 7.891;
        const starts = [0, 1, 2, 3, 4, 5].map((n) => base + n * 1000 + (i % 13) * 0.0137);
        const five = stunIntervals(starts.slice(0, 5), 200, 1000);
        const six = stunIntervals(starts, 200, 1000);
        expect(totalStunMs(five)).toBe(1000);
        expect(totalStunMs(six)).toBe(totalStunMs(five));
      }
    });

    it("上限 0 なら一度も止まらない", () => {
      expect(stunIntervals([1000], 200, 0)).toEqual([]);
    });

    it("上限があると、CPU のタイムの遅れも上限まで", () => {
      // あん（800 で打ち切り）を 450・650 に打つ。上限なしなら 450〜850 止まってタイム 1200、上限 300 なら 1100
      expect(cpuFinishMs(PACE_60, 3, stunIntervals([450, 650], 200))).toBe(1200);
      expect(cpuFinishMs(PACE_60, 3, stunIntervals([450, 650], 200, 300))).toBe(1100);
    });
  });

  it("止まっている間は、CPU の位置が進まない", () => {
    // 450 に打って 450〜650 で止まる。止まらなければ 600 に押す2キー目（n）は 800 に、800 の3キー目は 1000 にずれる
    const stuns = stunIntervals([450], 200);
    expect(cpuKanaAt(600, PACE_60, AN, stuns)).toBe(1);
    expect(cpuKanaAt(999, PACE_60, AN, stuns)).toBe(1);
    expect(cpuKanaAt(1000, PACE_60, AN, stuns)).toBe(2);
  });

  it("CPU のタイムには、ゴールする前に止まっていた時間を足す（800 → 1000）", () => {
    expect(cpuFinishMs(PACE_60, 3, stunIntervals([450], 200))).toBe(1000);
  });

  it("重なった分は二重に数えない（500 と 600 に打つ → 止まるのは 500〜800 の 300。タイムは 1100、1200 にしない）", () => {
    expect(cpuFinishMs(PACE_60, 3, stunIntervals([500, 600], 200))).toBe(1100);
  });

  it("離れた2回なら、それぞれの 200 を足す（タイム 1200）", () => {
    expect(cpuFinishMs(PACE_60, 3, stunIntervals([450, 700], 200))).toBe(1200);
  });

  it("CPU がゴールした後に打っても、タイムは変わらない", () => {
    expect(cpuFinishMs(PACE_60, 3, stunIntervals([900], 200))).toBe(800);
  });

  it("ゴールの直前に止まったら、その 200 は全部足す（790 に打つ → 1000）", () => {
    expect(cpuFinishMs(PACE_60, 3, stunIntervals([790], 200))).toBe(1000);
  });

  it("反応時間の間に止まっても、1キー目がずれる", () => {
    // 100 に打って 100〜300 で止まる → 1キー目は 600、タイムは 1000
    const stuns = stunIntervals([100], 200);
    expect(cpuKanaAt(599, PACE_60, AN, stuns)).toBe(0);
    expect(cpuKanaAt(600, PACE_60, AN, stuns)).toBe(1);
    expect(cpuFinishMs(PACE_60, 3, stuns)).toBe(1000);
  });

  it("次に動くまでの時間も、止まっていた分だけ延びる", () => {
    // 400 で1キー目（1かな）。次にかなが増えるのは3キー目（本来 800）。450〜650 で止まるので 1000 → 待ちは 600
    expect(cpuNextChangeMs(400, PACE_60, AN, stunIntervals([450], 200))).toBe(600);
  });

  it("待ってから位置を計算し直すと、止まった分を入れても最後まで進み、タイムの時刻ちょうどで打ち切る", () => {
    const progress = basicStrokeProgress("ぷろぐらみんぐ");
    const stuns = stunIntervals([1000, 1150, 2500], 200);
    const finish = cpuFinishMs(PACE_45, progress.length, stuns);
    let elapsed = 0;
    let kana = cpuKanaAt(elapsed, PACE_45, progress, stuns);
    for (let step = 0; step < 50; step += 1) {
      const wait = cpuNextChangeMs(elapsed, PACE_45, progress, stuns);
      if (wait === null) {
        break;
      }
      elapsed += wait;
      const next = cpuKanaAt(elapsed, PACE_45, progress, stuns);
      expect(next).toBeGreaterThan(kana);
      kana = next;
    }
    expect(kana).toBe(7);
    // 止まった時間は 1000〜1350（重なりで 350）と 2500〜2700（200）の合計 550
    expect(finish).toBeCloseTo(3600 + 550, 6);
    expect(cpuKanaAt(finish - 1, PACE_45, progress, stuns)).toBeLessThan(7);
  });

  it("止まっているか、あと何ミリ秒で止まり終わるか", () => {
    const stuns = stunIntervals([450], 200);
    expect(isCpuStunnedAt(449, stuns)).toBe(false);
    expect(isCpuStunnedAt(450, stuns)).toBe(true);
    expect(stunEndsInMs(500, stuns)).toBe(150);
    expect(isCpuStunnedAt(650, stuns)).toBe(false);
    expect(stunEndsInMs(650, stuns)).toBeNull();
  });
});
