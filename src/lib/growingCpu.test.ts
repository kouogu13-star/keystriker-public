import { describe, expect, it } from "vitest";
import type { SessionRecord } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { cpuFinishMs } from "./cpuRival";
import {
  GROWING_MAX_REACTION_MS,
  GROWING_MIN_RECORDS,
  grownSinceFirst,
  growingCpuFrom,
  growthJourneyOf,
  growthNewsOf,
  growthSkipReason,
  isUsableForGrowth,
  median,
} from "./growingCpu";

const BASE: SessionRecord = {
  version: 1,
  id: "id",
  language: "ja",
  topicId: "it-01",
  cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 },
  playedAt: 1_760_000_000_000,
  durationMs: 0,
  reactionMs: 0,
  firstKeyCorrect: true,
  correctKeys: 0,
  misses: [],
};

/**
 * 「反応 reactionMs、その後は wpm の一定の速さ」で、ミスなしで keys キーを打ち切った記録を作る。
 * 1キー目を reactionMs に押し、残りの (keys − 1) キーを、1キー 60,000 ÷ (wpm × 5) ミリ秒ずつで打つ
 */
function steadyPlay(keys: number, wpm: number, reactionMs: number): SessionRecord {
  const keyIntervalMs = 60_000 / (wpm * 5);
  return {
    ...BASE,
    correctKeys: keys,
    firstKeyCorrect: true,
    reactionMs,
    durationMs: reactionMs + (keys - 1) * keyIntervalMs,
  };
}

describe("median", () => {
  it("奇数個なら、まん中の値（並べ替えてから取る）", () => {
    expect(median([5, 1, 3])).toBe(3);
  });

  it("偶数個なら、まん中の2つの平均", () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("空なら null", () => {
    expect(median([])).toBeNull();
  });
});

describe("isUsableForGrowth", () => {
  it(`反応時間が ${GROWING_MAX_REACTION_MS}ミリ秒ちょうどまでは使う、超えたら使わない`, () => {
    expect(isUsableForGrowth(steadyPlay(10, 50, GROWING_MAX_REACTION_MS))).toBe(true);
    expect(isUsableForGrowth(steadyPlay(10, 50, GROWING_MAX_REACTION_MS + 1))).toBe(false);
  });

  it("打つ速さが測れない記録は使わない", () => {
    expect(isUsableForGrowth({ ...BASE, correctKeys: 1, reactionMs: 400, durationMs: 400 })).toBe(false);
  });
});

describe("growthSkipReason（結果の画面に、数えなかった理由を出すため）", () => {
  it("使える記録なら null", () => {
    expect(growthSkipReason(steadyPlay(10, 50, GROWING_MAX_REACTION_MS))).toBeNull();
  });

  it("反応時間が長すぎたら slowStart", () => {
    expect(growthSkipReason(steadyPlay(10, 50, GROWING_MAX_REACTION_MS + 1))).toBe("slowStart");
  });

  it("打つ速さが測れなければ noWpm（反応時間が長くても、こちらを先に返す）", () => {
    expect(growthSkipReason({ ...BASE, correctKeys: 1, reactionMs: 400, durationMs: 400 })).toBe("noWpm");
    expect(growthSkipReason({ ...BASE, correctKeys: 1, reactionMs: 9000, durationMs: 9000 })).toBe("noWpm");
  });
});

describe("growingCpuFrom", () => {
  it(`使える記録が ${GROWING_MIN_RECORDS}回より少ないうちは、まだ作らない（あと何回かを返す）`, () => {
    expect(growingCpuFrom([])).toEqual({ ready: false, remaining: 3 });
    expect(growingCpuFrom([steadyPlay(10, 50, 400), steadyPlay(10, 50, 400)])).toEqual({
      ready: false,
      remaining: 1,
    });
  });

  it("3回目で作れる。WPM は整数、反応時間は 0.1秒単位に丸める", () => {
    const records = [steadyPlay(10, 50.4, 430), steadyPlay(12, 50.4, 430), steadyPlay(8, 50.4, 430)];
    expect(growingCpuFrom(records)).toEqual({ ready: true, wpm: 50, reactionMs: 400 });
  });

  it("丸めの境目（52.5 WPM → 53、0.45秒 → 0.5秒）", () => {
    // 正しい8キー（最初のキーを引いて7キー）を 1.6秒で → 7 × 60,000 ÷ (5 × 1,600) = 52.5 ちょうど。
    // steadyPlay で作ると、時間の側に小数の誤差が入って境目を確かめられないので、割り切れる数で直接作る
    const atBoundary: SessionRecord = { ...BASE, correctKeys: 8, firstKeyCorrect: true, reactionMs: 450, durationMs: 2050 };
    const records = [atBoundary, atBoundary, atBoundary];
    expect(growingCpuFrom(records)).toEqual({ ready: true, wpm: 53, reactionMs: 500 });
  });

  it("WPM と反応時間は、それぞれ別に中央値を取る", () => {
    const records = [steadyPlay(10, 40, 300), steadyPlay(10, 60, 900), steadyPlay(10, 50, 500)];
    expect(growingCpuFrom(records)).toEqual({ ready: true, wpm: 50, reactionMs: 500 });
  });

  it("新しい方の5回だけを使う（古い2回のとても遅い記録は入らない）", () => {
    const old = [steadyPlay(10, 10, 400), steadyPlay(10, 10, 400)];
    const recent = [40, 42, 44, 46, 48].map((wpm) => steadyPlay(10, wpm, 400));
    expect(growingCpuFrom([...old, ...recent])).toEqual({ ready: true, wpm: 44, reactionMs: 400 });
  });

  it("反応時間が3秒を超えた記録は数えない。その回の代わりに、もう1つ前の記録を使う", () => {
    const records = [
      steadyPlay(10, 50, 400),
      steadyPlay(10, 50, 400),
      // タブを離れていた回。数に入れると、反応時間の中央値が引っぱられ、CPU が遅くなる
      steadyPlay(10, 20, 9000),
      steadyPlay(10, 50, 400),
    ];
    expect(growingCpuFrom(records)).toEqual({ ready: true, wpm: 50, reactionMs: 400 });
    expect(growingCpuFrom(records.slice(0, 3))).toEqual({ ready: false, remaining: 1 });
  });

  it("どの速さの CPU と遊んだ回も、同じように数える", () => {
    const records: SessionRecord[] = [
      { ...steadyPlay(10, 50, 400), cpu: { kind: "fixed", speed: "slow", wpm: 25, reactionMs: 400 } },
      { ...steadyPlay(10, 50, 400), cpu: { kind: "fixed", speed: "fast", wpm: 70, reactionMs: 400 } },
      { ...steadyPlay(10, 50, 400), cpu: { kind: "growing", wpm: 30, reactionMs: 500 } },
    ];
    expect(growingCpuFrom(records)).toEqual({ ready: true, wpm: 50, reactionMs: 400 });
  });

  it("最初のキーがミスの回も、1 を引かずに測った WPM で数える", () => {
    // ミスで始めて、正しい10キーを 2秒で打った → 10 ÷ 5 ÷ (2/60) = 60 WPM
    const missFirst: SessionRecord = { ...BASE, correctKeys: 10, firstKeyCorrect: false, reactionMs: 400, durationMs: 2400 };
    expect(growingCpuFrom([missFirst, missFirst, missFirst])).toEqual({ ready: true, wpm: 60, reactionMs: 400 });
  });
});

describe("狙いの証明: お題の長さが違っても、成長する CPU は自分と同じタイムになる", () => {
  // 架空のプレイヤー: 反応 0.4秒、その後は 52.4 WPM の一定の速さで、ミスなしで打つ。
  // 52.4 にしたのは、整数に丸める（→ 52）ときの誤差もわざと入れて確かめるため
  const PLAYER_WPM = 52.4;
  const PLAYER_REACTION_MS = 400;
  // お題の長さは 5〜14キー（topics.ts の短いものと長いもの）
  const SHORT = 5;
  const LONG = 14;

  /**
   * 許してよい差（ミリ秒）の上限。丸めで生まれる誤差だけを、CPU 側の値から計算する。
   * - 反応時間: 0.1秒単位に四捨五入するので、ずれは最大 50ミリ秒
   * - 打つ速さ: 整数に四捨五入するので、本当の WPM（W）と丸めた WPM（W'）の差は最大 0.5。
   *   1キーの時間は 12,000 ÷ WPM ミリ秒（60,000 ÷ 5）なので、1キーあたりのずれは
   *   |12,000/W' − 12,000/W| = 12,000 × |W − W'| ÷ (W × W') ≦ 12,000 × 0.5 ÷ (W' × (W' − 0.5))
   *   （W は W' − 0.5 以上なので、分母を小さく見積もった最大値）。これが (キー数 − 1) 回たまる
   */
  function allowedGapMs(keys: number, cpuWpm: number): number {
    const perKeyMs = (12_000 * 0.5) / (cpuWpm * (cpuWpm - 0.5));
    return 50 + (keys - 1) * perKeyMs;
  }

  // 短いお題と長いお題を混ぜて遊んだ記録（新しい5回）
  const records = [SHORT, LONG, 9, SHORT, LONG].map((keys) => steadyPlay(keys, PLAYER_WPM, PLAYER_REACTION_MS));
  const cpu = growingCpuFrom(records);

  it("記録の長さがばらばらでも、CPU は 52 WPM・反応 0.4秒になる", () => {
    expect(cpu).toEqual({ ready: true, wpm: 52, reactionMs: 400 });
  });

  it.each([SHORT, 6, 7, 8, 9, 10, 11, 12, 13, LONG])("%iキーのお題で、CPU のタイムが自分のタイムと許す差の中で一致する", (keys) => {
    if (!cpu.ready) {
      throw new Error("成長する CPU が作れていない");
    }
    const playerMs = steadyPlay(keys, PLAYER_WPM, PLAYER_REACTION_MS).durationMs;
    // 画面で CPU を走らせるのと同じ関数（cpuRival.ts）でタイムを出す
    const cpuMs = cpuFinishMs({ wpm: cpu.wpm, reactionMs: cpu.reactionMs }, keys);
    expect(Math.abs(cpuMs - playerMs)).toBeLessThanOrEqual(allowedGapMs(keys, cpu.wpm));
  });

  it("長いお題（14キー）でも、許す差は 0.1秒より小さい（画面のタイムで見てもほぼ同じ）", () => {
    if (!cpu.ready) {
      throw new Error("成長する CPU が作れていない");
    }
    // 50 + 13 × 6,000 ÷ (52 × 51.5) ≒ 79.1ミリ秒
    expect(allowedGapMs(LONG, cpu.wpm)).toBeCloseTo(79.1, 1);
    expect(allowedGapMs(LONG, cpu.wpm)).toBeLessThan(100);
  });
});

describe("growthJourneyOf（どれだけ育ったかと、次に育つ条件）", () => {
  const plays = (wpms: readonly number[]) => wpms.map((wpm) => steadyPlay(100, wpm, 400));
  const wpmOf = (records: readonly SessionRecord[]): number => {
    const cpu = growingCpuFrom(records);
    return cpu.ready ? cpu.wpm : 0;
  };

  it("強さが決まるまでは null", () => {
    expect(growthJourneyOf(plays([40, 40]))).toBeNull();
  });

  it("出会ったときの強さは、最初の3回で決まった強さのまま変わらない", () => {
    const journey = growthJourneyOf(plays([40, 41, 42, 50, 50, 50, 50, 50]));
    expect(journey?.firstWpm).toBe(41);
    expect(journey === null ? null : grownSinceFirst(journey)).toBe(9);
  });

  it("画面に出した回数だけ、出した速さで打つと、本当に育つ。1回少ないと育たない", () => {
    const histories = [[40, 40, 40], [40, 45, 50], [50, 45, 40, 60], [30, 60, 30, 60, 30], [44, 43, 47, 41, 44, 52], [60, 50, 40, 30, 20]];
    for (const history of histories) {
      const records = plays(history);
      const journey = growthJourneyOf(records);
      expect(journey).not.toBeNull();
      if (journey === null) continue;
      const more = (count: number) => [...records, ...plays(Array.from({ length: count }, () => journey.targetWpm))];
      expect(wpmOf(more(journey.matchesToGrow)), history.join()).toBeGreaterThan(wpmOf(records));
      if (journey.matchesToGrow > 1) {
        expect(wpmOf(more(journey.matchesToGrow - 1)), history.join()).toBeLessThanOrEqual(wpmOf(records));
      }
    }
  });
});

describe("growthNewsOf（次の試合の始まりに出す知らせ）", () => {
  const ready = (wpm: number) => ({ ready: true, wpm, reactionMs: 400 }) as const;
  const waiting = { ready: false, remaining: 1 } as const;

  it("育ったときと、強さが初めて決まったときだけ出す。同じか遅くなったときは出さない", () => {
    expect(growthNewsOf({ before: ready(40), after: ready(42), skipped: null })).toEqual({ from: 40, to: 42 });
    expect(growthNewsOf({ before: waiting, after: ready(42), skipped: null })).toEqual({ from: null, to: 42 });
    expect(growthNewsOf({ before: ready(42), after: ready(42), skipped: null })).toBeNull();
    expect(growthNewsOf({ before: ready(42), after: ready(41), skipped: null })).toBeNull();
    expect(growthNewsOf({ before: waiting, after: waiting, skipped: null })).toBeNull();
    expect(growthNewsOf(null)).toBeNull();
  });
});
