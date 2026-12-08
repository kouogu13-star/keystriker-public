import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import {
  cpuFinishMs,
  cpuKanaAt,
  cpuNextChangeMs,
  isCpuRushingAt,
  rushBoundaryInMs,
  stunIntervals,
  type CpuPace,
  type RushInterval,
  type StunInterval,
} from "./cpuRival";

// BATTLE RACE の加速攻撃（2026-11-23）。CPU が決まった区間だけ rate 倍の速さで進む。
// 60 WPM・反応 0 にして、200ミリ秒に1キー、1キー = 1文字のお題で数えやすくする
const PACE: CpuPace = { wpm: 60, reactionMs: 0 };
const COURSE: readonly number[] = Array.from({ length: 40 }, (_, index) => index + 1);
// 1000〜4000ミリ秒の3秒間、1.3倍
const RUSH: RushInterval = { startMs: 1000, endMs: 4000, rate: 1.3 };

describe("cpuKanaAt（加速の区間）", () => {
  it("加速の前は、今までと同じ", () => {
    expect(cpuKanaAt(1000, PACE, COURSE, [], [RUSH])).toBe(cpuKanaAt(1000, PACE, COURSE));
    expect(cpuKanaAt(1000, PACE, COURSE, [], [RUSH])).toBe(6);
  });

  it("加速の間は 1.3倍で進む（2000ミリ秒なら、進めた時間は 1000 + 1000 × 1.3 = 2300）", () => {
    // 1 + floor(2300 / 200) = 12
    expect(cpuKanaAt(2000, PACE, COURSE, [], [RUSH])).toBe(12);
    expect(cpuKanaAt(2000, PACE, COURSE)).toBe(11);
  });

  it("加速が終わった後は、得した分だけ先にいる（3秒 × 0.3 = 900ミリ秒、4.5キー分）", () => {
    // 4000ミリ秒で進めた時間は 4900。1 + floor(4900 / 200) = 25（加速なしなら 21）
    expect(cpuKanaAt(4000, PACE, COURSE, [], [RUSH])).toBe(25);
    expect(cpuKanaAt(4000, PACE, COURSE)).toBe(21);
    // 5000ミリ秒で 5900。1 + 29 = 30
    expect(cpuKanaAt(5000, PACE, COURSE, [], [RUSH])).toBe(30);
  });

  it("止まっている区間と重なったところは、止まる方が勝つ", () => {
    const stuns: StunInterval[] = [{ startMs: 2000, endMs: 2500 }];
    // 進めた時間 = 1000 + 1000 × 1.3 + 0 + 1500 × 1.3 = 4250。1 + floor(4250 / 200) = 22
    expect(cpuKanaAt(4000, PACE, COURSE, stuns, [RUSH])).toBe(22);
    // 止まっている間は進まない
    expect(cpuKanaAt(2100, PACE, COURSE, stuns, [RUSH])).toBe(cpuKanaAt(2499, PACE, COURSE, stuns, [RUSH]));
  });

  it("加速が無いときは、作り替える前の式（止まっていた時間を引くだけ）と同じ結果になる", () => {
    // 作り替える前（ca42d33）の cpuRival.ts の式を、ここに手で書き写して比べる。
    // 新しい関数どうしを比べるだけだと、どちらも同じ新しいコードを通るので、失敗しようがないため（Claude Code のレビュー）
    const oldActiveMs = (elapsed: number, stuns: readonly StunInterval[]): number => {
      let stopped = 0;
      for (const stun of stuns) {
        if (stun.startMs >= elapsed) {
          break;
        }
        stopped += Math.min(stun.endMs, elapsed) - stun.startMs;
      }
      return elapsed - stopped;
    };
    const oldRealMs = (activeMs: number, stuns: readonly StunInterval[]): number => {
      let real = 0;
      let active = 0;
      for (const stun of stuns) {
        if (activeMs - active <= stun.startMs - real) {
          return real + (activeMs - active);
        }
        active += stun.startMs - real;
        real = stun.endMs;
      }
      return real + (activeMs - active);
    };
    const oldKanaAt = (elapsed: number, stuns: readonly StunInterval[]): number => {
      const active = oldActiveMs(elapsed, stuns);
      if (!(active >= PACE.reactionMs)) {
        return 0;
      }
      const typed = 1 + Math.floor(((active - PACE.reactionMs) * PACE.wpm * 5) / 60_000);
      const index = Math.min(typed, COURSE.length) - 1;
      return index < 0 ? 0 : (COURSE[index] ?? 0);
    };
    const oldNextChangeMs = (elapsed: number, stuns: readonly StunInterval[]): number | null => {
      const current = oldKanaAt(elapsed, stuns);
      const nextIndex = COURSE.findIndex((kana) => kana > current);
      if (nextIndex < 0) {
        return null;
      }
      const keyAt = PACE.reactionMs + (nextIndex * 60_000) / (PACE.wpm * 5);
      return Math.max(0, Math.ceil(oldRealMs(keyAt, stuns) - Math.max(0, elapsed)));
    };
    const stunSets = [[], stunIntervals([500, 1500, 1550, 3000], 200, 1000), stunIntervals([0, 2200, 2300], 500, 900)];
    for (const stuns of stunSets) {
      for (let elapsed = 0; elapsed <= 9000; elapsed += 37) {
        expect(cpuKanaAt(elapsed, PACE, COURSE, stuns)).toBe(oldKanaAt(elapsed, stuns));
        expect(cpuNextChangeMs(elapsed, PACE, COURSE, stuns)).toBe(oldNextChangeMs(elapsed, stuns));
      }
      expect(cpuFinishMs(PACE, 26, stuns)).toBe(oldRealMs(PACE.reactionMs + (25 * 60_000) / (PACE.wpm * 5), stuns));
    }
  });

  it("倍率が 0 以下・数でない加速は使わない（使い方のミスで CPU が止まったり飛んだりしない）", () => {
    const broken: RushInterval[] = [
      { startMs: 1000, endMs: 4000, rate: 0 },
      { startMs: 1000, endMs: 4000, rate: -1 },
      { startMs: 1000, endMs: 4000, rate: Number.NaN },
      { startMs: Number.NaN, endMs: 4000, rate: 1.3 },
    ];
    for (const rush of broken) {
      expect(cpuKanaAt(3000, PACE, COURSE, [], [rush])).toBe(cpuKanaAt(3000, PACE, COURSE));
    }
  });
});

describe("cpuNextChangeMs（加速の区間）", () => {
  it("加速の間は、次の文字までの時間が 1.3分の1 になる", () => {
    // 1000ミリ秒で 6文字。7文字目（7キー目）は進めた時間 1200 で押す → 本当の時刻は 1000 + 200 / 1.3 ≒ 1153.8
    expect(cpuNextChangeMs(1000, PACE, COURSE, [], [RUSH])).toBe(154);
  });

  it("待った後には、必ず次の文字に進んでいる（時間が進んで位置が戻ることもない）", () => {
    const stuns: StunInterval[] = [{ startMs: 2000, endMs: 2500 }];
    let previous = 0;
    for (let elapsed = 0; elapsed <= 7000; elapsed += 29) {
      const now = cpuKanaAt(elapsed, PACE, COURSE, stuns, [RUSH]);
      expect(now).toBeGreaterThanOrEqual(previous);
      previous = now;
      const wait = cpuNextChangeMs(elapsed, PACE, COURSE, stuns, [RUSH]);
      if (wait !== null) {
        expect(cpuKanaAt(elapsed + wait, PACE, COURSE, stuns, [RUSH])).toBeGreaterThan(now);
      }
    }
  });
});

describe("cpuFinishMs（加速の区間）", () => {
  it("ゴール前の加速の分だけ、タイムが縮む", () => {
    // 26キーなら、最後のキーは進めた時間 5000 で押す。加速なしなら 5000ミリ秒
    expect(cpuFinishMs(PACE, 26)).toBe(5000);
    // 4000ミリ秒の時点で 4900 進んでいるので、残り 100 → 4100ミリ秒
    expect(cpuFinishMs(PACE, 26, [], [RUSH])).toBe(4100);
  });

  it("ゴールの後に始まった加速は、タイムに効かない", () => {
    expect(cpuFinishMs(PACE, 26, [], [{ startMs: 6000, endMs: 9000, rate: 1.3 }])).toBe(5000);
  });

  it("加速の途中でゴールしたら、その速さで割り戻した時刻になる", () => {
    // 11キー: 進めた時間 2000 で押す。1000 + (2000 − 1000) / 1.3 ≒ 1769.2
    expect(cpuFinishMs(PACE, 11, [], [RUSH])).toBeCloseTo(1000 + 1000 / 1.3, 6);
  });

  it("止まる区間と加速の区間が両方あるとき", () => {
    const stuns: StunInterval[] = [{ startMs: 2000, endMs: 2500 }];
    // 4000ミリ秒で 4250 進んでいる。26キー（5000）まで残り 750 → 4750ミリ秒
    expect(cpuFinishMs(PACE, 26, stuns, [RUSH])).toBe(4750);
  });
});

describe("isCpuRushingAt と rushBoundaryInMs", () => {
  it("区間の中だけ加速している（終わりの時刻は含まない）", () => {
    expect(isCpuRushingAt(999, [RUSH])).toBe(false);
    expect(isCpuRushingAt(1000, [RUSH])).toBe(true);
    expect(isCpuRushingAt(3999, [RUSH])).toBe(true);
    expect(isCpuRushingAt(4000, [RUSH])).toBe(false);
  });

  it("止まっている間は、加速の区間の中でも加速していない", () => {
    expect(isCpuRushingAt(2200, [RUSH], [{ startMs: 2000, endMs: 2500 }])).toBe(false);
    expect(isCpuRushingAt(2600, [RUSH], [{ startMs: 2000, endMs: 2500 }])).toBe(true);
  });

  it("次に加速が始まるか終わるまでの時間。もう端が無ければ null", () => {
    expect(rushBoundaryInMs(500, [RUSH])).toBe(500);
    expect(rushBoundaryInMs(1500, [RUSH])).toBe(2500);
    expect(rushBoundaryInMs(3999.5, [RUSH])).toBe(1);
    expect(rushBoundaryInMs(4000, [RUSH])).toBeNull();
    expect(rushBoundaryInMs(0, [])).toBeNull();
  });
});
