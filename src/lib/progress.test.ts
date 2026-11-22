import { describe, expect, it } from "vitest";
import type { SessionMiss, SessionRecordV1, SessionRecordV2 } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import {
  PROGRESS_WINDOW,
  averageOf,
  keyMissRate,
  localDayKey,
  movingAverage,
  progressPoints,
  progressSummary,
  recordAccuracy,
  streakDays,
  weakKeyTrends,
} from "./progress";
import { weakKeysFrom } from "./weakKeys";

const DAY = 24 * 60 * 60 * 1000;
// 2026-11-16 12:00（端末の時刻）。日付の境目から遠い時刻にして、どの時間帯の端末でも同じ日付になるようにする
const NOW = new Date(2026, 10, 16, 12).getTime();

/**
 * 版2の記録を作る。durationMs と correctKeys から WPM が決まる
 * （typingWpm: (correctKeys - 1) ÷ 5 ÷ ((durationMs - reactionMs) / 60000)）
 */
function play(options: {
  playedAt?: number;
  durationMs?: number;
  correctKeys?: number;
  missedKeys?: readonly string[];
  appearances?: Record<string, number>;
}): SessionRecordV2 {
  const missedKeys = options.missedKeys ?? [];
  const misses: SessionMiss[] = missedKeys.map((expected) => ({ expected, pressed: "?" }));
  const expectedCounts: Record<string, number> = { ...(options.appearances ?? {}) };
  for (const key of missedKeys) {
    expectedCounts[key] = (expectedCounts[key] ?? 0) + 1;
  }
  return {
    version: 2,
    id: "id",
    language: "ja",
    topicId: "it-01",
    cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 },
    playedAt: options.playedAt ?? NOW,
    durationMs: options.durationMs ?? 12_400,
    reactionMs: 400,
    firstKeyCorrect: true,
    correctKeys: options.correctKeys ?? 61,
    misses,
    expectedCounts,
  };
}

describe("recordAccuracy と progressPoints", () => {
  it("正確率は 正しく打った数 ÷（正しく打った数 + ミス）", () => {
    expect(recordAccuracy(play({ correctKeys: 9, missedKeys: ["a"] }))).toBeCloseTo(0.9);
  });

  it("1打もしていない記録は null（0 で割らない）", () => {
    expect(recordAccuracy(play({ correctKeys: 0 }))).toBeNull();
  });

  it("古い順に並べ、WPM と正確率を点にする（保存の順が崩れていても）", () => {
    const later = play({ playedAt: NOW, durationMs: 6_400 });
    const earlier = play({ playedAt: NOW - DAY });
    const points = progressPoints([later, earlier]);
    expect(points.map((point) => point.playedAt)).toEqual([NOW - DAY, NOW]);
    expect(points[0]?.wpm).toBeCloseTo(60);
    expect(points[1]?.wpm).toBeCloseTo(120);
  });

  it("版1の記録も点にする（WPM と正確率は版1でも出せる）", () => {
    const v2 = play({});
    const v1: SessionRecordV1 = {
      version: 1,
      id: v2.id,
      language: v2.language,
      topicId: v2.topicId,
      cpu: v2.cpu,
      playedAt: v2.playedAt,
      durationMs: v2.durationMs,
      reactionMs: v2.reactionMs,
      firstKeyCorrect: v2.firstKeyCorrect,
      correctKeys: v2.correctKeys,
      misses: v2.misses,
    };
    expect(progressPoints([v1])[0]?.wpm).toBeCloseTo(60);
  });
});

describe("averageOf と movingAverage", () => {
  it("null を除いて平均する。1つも無ければ null", () => {
    expect(averageOf([10, null, 20])).toBe(15);
    expect(averageOf([null])).toBeNull();
    expect(averageOf([])).toBeNull();
  });

  it("移動平均は、その試合を含めた直前の window 試合。最初の方は、そこまでの試合だけで出す", () => {
    expect(movingAverage([10, 20, 30, 40], 2)).toEqual([10, 15, 25, 35]);
  });

  it("window が 0 以下や小数でも壊れない（1 として扱う）", () => {
    expect(movingAverage([10, 20], 0)).toEqual([10, 20]);
    expect(movingAverage([10, 20], 1.9)).toEqual([10, 20]);
  });
});

describe("streakDays（何日続けて遊んでいるか）", () => {
  it("今日・昨日・一昨日に遊んでいれば 3", () => {
    expect(streakDays([NOW, NOW - DAY, NOW - 2 * DAY], NOW)).toBe(3);
  });

  it("同じ日に何試合遊んでも、1日と数える", () => {
    expect(streakDays([NOW, NOW - 60_000, NOW - 120_000], NOW)).toBe(1);
  });

  it("今日まだ遊んでいなくても、昨日まで続いていれば数える（今日遊べば続く）", () => {
    expect(streakDays([NOW - DAY, NOW - 2 * DAY], NOW)).toBe(2);
  });

  it("一昨日で途切れていたら 0", () => {
    expect(streakDays([NOW - 2 * DAY, NOW - 3 * DAY], NOW)).toBe(0);
  });

  it("間が1日空いたら、そこで止める", () => {
    expect(streakDays([NOW, NOW - DAY, NOW - 3 * DAY], NOW)).toBe(2);
  });

  it("記録が無ければ 0", () => {
    expect(streakDays([], NOW)).toBe(0);
  });

  it("日付は端末の時刻で決める（夜 23 時と翌朝 1 時は別の日）", () => {
    const night = new Date(2026, 10, 15, 23).getTime();
    const morning = new Date(2026, 10, 16, 1).getTime();
    expect(localDayKey(night)).not.toBe(localDayKey(morning));
    expect(streakDays([night, morning], NOW)).toBe(2);
  });
});

describe("progressSummary", () => {
  it("記録が無ければ、数は 0、平均と最高は null", () => {
    expect(progressSummary([], NOW)).toEqual({
      totalMatches: 0,
      daysPlayed: 0,
      streakDays: 0,
      bestWpm: null,
      recentWpm: null,
      recentAccuracy: null,
      previousWpm: null,
      previousAccuracy: null,
    });
  });

  it("最近10試合と、その前の10試合の平均を分けて出す", () => {
    // 前の10試合は 60 WPM、最近の10試合は 120 WPM
    const previous = Array.from({ length: PROGRESS_WINDOW }, (_, i) => play({ playedAt: NOW - 100_000 + i }));
    const recent = Array.from({ length: PROGRESS_WINDOW }, (_, i) =>
      play({ playedAt: NOW - 50_000 + i, durationMs: 6_400 }),
    );
    const summary = progressSummary([...recent, ...previous], NOW);
    expect(summary.totalMatches).toBe(20);
    expect(summary.recentWpm).toBeCloseTo(120);
    expect(summary.previousWpm).toBeCloseTo(60);
    expect(summary.bestWpm).toBeCloseTo(120);
  });

  it("10試合以下なら、前の平均は null（比べるものが無い）", () => {
    const records = Array.from({ length: PROGRESS_WINDOW }, (_, i) => play({ playedAt: NOW - i }));
    expect(progressSummary(records, NOW).previousWpm).toBeNull();
  });

  it("11試合なら、前の平均は 1試合ぶんで出す", () => {
    const records = Array.from({ length: PROGRESS_WINDOW + 1 }, (_, i) =>
      play({ playedAt: NOW - i, durationMs: i === PROGRESS_WINDOW ? 6_400 : 12_400 }),
    );
    expect(progressSummary(records, NOW).previousWpm).toBeCloseTo(120);
  });

  it("遊んだ日数は、日付の違う日の数", () => {
    const records = [play({ playedAt: NOW }), play({ playedAt: NOW - 1000 }), play({ playedAt: NOW - 5 * DAY })];
    const summary = progressSummary(records, NOW);
    expect(summary.daysPlayed).toBe(2);
    expect(summary.streakDays).toBe(1);
  });
});

describe("keyMissRate と weakKeyTrends", () => {
  it("ミス率は weakKeysFrom と同じ数え方（打ち直しの分を引く）", () => {
    // h が4回出て2回ミス → expectedCounts は 6、打った回数は 4、ミス率 0.5
    expect(keyMissRate([play({ appearances: { h: 4 }, missedKeys: ["h", "h"] })], "h")).toBe(0.5);
  });

  it("ミス率は weakKeysFrom の missRate と、同じ記録で一致する（2つの数え方が食い違ったら落ちる）", () => {
    const records = [
      play({ playedAt: NOW - 3, appearances: { h: 6, k: 5 }, missedKeys: ["h", "h", "k"] }),
      play({ playedAt: NOW - 2, appearances: { h: 3, k: 4 }, missedKeys: ["h", "k", "k"] }),
      play({ playedAt: NOW - 1, appearances: { h: 2 }, missedKeys: ["h", "h", "h"] }),
    ];
    const weak = weakKeysFrom(records);
    expect(weak.length).toBeGreaterThan(0);
    for (const entry of weak) {
      expect(keyMissRate(records, entry.key), entry.key).toBeCloseTo(entry.missRate);
    }
  });

  it("打った回数が 0 なら null", () => {
    expect(keyMissRate([play({})], "h")).toBeNull();
  });

  it("最近10試合と、その前の10試合のミス率を出す", () => {
    const previous = Array.from({ length: PROGRESS_WINDOW }, (_, i) =>
      play({ playedAt: NOW - 100_000 + i, appearances: { h: 4 }, missedKeys: ["h", "h"] }),
    );
    const recent = Array.from({ length: PROGRESS_WINDOW }, (_, i) =>
      play({ playedAt: NOW - 50_000 + i, appearances: { h: 4 } }),
    );
    expect(weakKeyTrends([...previous, ...recent], ["h"])).toEqual([{ key: "h", recentRate: 0, previousRate: 0.5 }]);
  });

  it("10試合以下なら、前のミス率は null", () => {
    expect(weakKeyTrends([play({ appearances: { h: 4 }, missedKeys: ["h"] })], ["h"])[0]?.previousRate).toBeNull();
  });
});
