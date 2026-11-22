// 記録の推移（RECORD 画面）に出す数を、保存した記録から計算する（2026-11-16）。
// 「タイピング練習を続けたいけど続かない人」に、成長が目で見えるようにするための画面。
// 画面に依存しない純粋な関数にして、単体テストで確かめる。記録の形（SessionRecord）は変えない。

import type { SessionRecord, SessionRecordV2 } from "@/types/typing";
import { isShiftSlip } from "./missKeys";
import { typingWpm } from "./sessionRecord";

/** 最近の平均と、その前の平均を比べるときの試合数 */
export const PROGRESS_WINDOW = 10;
/** グラフに出す試合数（古いものは出さない。点が多すぎると線が読めないため） */
export const PROGRESS_CHART_COUNT = 50;

/** グラフの1点（1試合） */
export interface ProgressPoint {
  readonly playedAt: number;
  /** 打つ速さ。測れない試合は null */
  readonly wpm: number | null;
  /** 正確率（0〜1）。1打もしていない試合は null */
  readonly accuracy: number | null;
}

/** 1試合の正確率。正しく打った数 ÷（正しく打った数 + ミスの数） */
export function recordAccuracy(record: SessionRecord): number | null {
  const total = record.correctKeys + record.misses.length;
  return total === 0 ? null : record.correctKeys / total;
}

/** 記録を古い順に並べ、1試合ずつ点にする */
export function progressPoints(records: readonly SessionRecord[]): ProgressPoint[] {
  return [...records]
    .sort((a, b) => a.playedAt - b.playedAt)
    .map((record) => ({ playedAt: record.playedAt, wpm: typingWpm(record), accuracy: recordAccuracy(record) }));
}

/** null を除いた平均。1つも無ければ null */
export function averageOf(values: readonly (number | null)[]): number | null {
  const numbers = values.filter((value): value is number => value !== null && Number.isFinite(value));
  return numbers.length === 0 ? null : numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
}

/**
 * 移動平均（その試合を含めて、直前 window 試合の平均）。グラフの「平均の線」に使う。
 * 1試合目からも出す（そこまでの試合だけの平均）。線が途中から始まると、遊び始めの人に何も見えないため
 */
export function movingAverage(values: readonly (number | null)[], window: number): (number | null)[] {
  const size = Math.max(1, Math.trunc(window));
  return values.map((_, index) => averageOf(values.slice(Math.max(0, index - size + 1), index + 1)));
}

/** その時刻の「日付」（その人の端末の時刻で）。遊んだ日数と、続けた日数に使う */
export function localDayKey(time: number): string {
  const date = new Date(time);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** 日付の文字（localDayKey）を、1日ずつ前にたどれるように、その日の正午の時刻にする */
function dayStart(time: number): number {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTime();
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 何日続けて遊んでいるか。今日か昨日に遊んでいれば、そこから前へ1日ずつ数える。
 * 昨日まで続いていて今日まだ遊んでいない人を 0 にしないため（今日遊べば続く）。一昨日より前で途切れていたら 0
 * @param now いまの時刻（テストで決めるため引数にする）
 */
export function streakDays(playedAts: readonly number[], now: number, toDayKey = localDayKey): number {
  const days = new Set(playedAts.map(toDayKey));
  let cursor = dayStart(now);
  if (!days.has(toDayKey(cursor))) {
    cursor -= DAY_MS;
    if (!days.has(toDayKey(cursor))) {
      return 0;
    }
  }
  let count = 0;
  while (days.has(toDayKey(cursor))) {
    count += 1;
    cursor -= DAY_MS;
  }
  return count;
}

/** RECORD 画面の上に出す数と、最近と前の比べ */
export interface ProgressSummary {
  readonly totalMatches: number;
  readonly daysPlayed: number;
  readonly streakDays: number;
  /** いちばん速かった試合の WPM。測れた試合が無ければ null */
  readonly bestWpm: number | null;
  /** 最近 PROGRESS_WINDOW 試合の平均 */
  readonly recentWpm: number | null;
  readonly recentAccuracy: number | null;
  /**
   * その前の PROGRESS_WINDOW 試合の平均。比べられるだけの試合が無いとき（前の窓が空）は null。
   * 前の窓が10試合に足りなくても、1試合でもあれば平均を出す（遊び始めでも変化が見えるように）
   */
  readonly previousWpm: number | null;
  readonly previousAccuracy: number | null;
}

/**
 * @param records 保存した記録（並びは問わない）
 * @param now いまの時刻（続けた日数に使う）
 */
export function progressSummary(
  records: readonly SessionRecord[],
  now: number,
  toDayKey = localDayKey,
): ProgressSummary {
  const points = progressPoints(records);
  const recent = points.slice(-PROGRESS_WINDOW);
  const previous = points.slice(-PROGRESS_WINDOW * 2, -PROGRESS_WINDOW);
  const wpms = points.map((point) => point.wpm).filter((wpm): wpm is number => wpm !== null);
  return {
    totalMatches: points.length,
    daysPlayed: new Set(points.map((point) => toDayKey(point.playedAt))).size,
    streakDays: streakDays(
      points.map((point) => point.playedAt),
      now,
      toDayKey,
    ),
    bestWpm: wpms.length === 0 ? null : Math.max(...wpms),
    recentWpm: averageOf(recent.map((point) => point.wpm)),
    recentAccuracy: averageOf(recent.map((point) => point.accuracy)),
    previousWpm: averageOf(previous.map((point) => point.wpm)),
    previousAccuracy: averageOf(previous.map((point) => point.accuracy)),
  };
}

/**
 * そのキーのミス率（ミスした回数 ÷ 打った回数）。数え方は weakKeys.ts の weakKeysFrom と同じ。
 * 版2の記録だけを数える。打った回数が0なら null
 */
export function keyMissRate(records: readonly SessionRecord[], key: string): number | null {
  let expected = 0;
  let misses = 0;
  let allMisses = 0;
  for (const record of records) {
    if (record.version !== 2) {
      continue;
    }
    expected += record.expectedCounts[key] ?? 0;
    const keyMisses = record.misses.filter((miss) => miss.expected === key);
    allMisses += keyMisses.length;
    // Shift の押し間違いはミスに数えない（weakKeysFrom と同じ。打った回数からは、すべてのミスを引く）
    misses += keyMisses.filter((miss) => !isShiftSlip(miss.expected, miss.pressed)).length;
  }
  const attempts = Math.max(0, expected - allMisses);
  return attempts === 0 ? null : misses / attempts;
}

/** 苦手キー1つの、最近と前のミス率 */
export interface WeakKeyTrend {
  readonly key: string;
  readonly recentRate: number | null;
  readonly previousRate: number | null;
}

/**
 * 苦手キーごとに、最近 PROGRESS_WINDOW 試合と、その前の PROGRESS_WINDOW 試合のミス率を出す。
 * 版2の記録だけで窓を作る（版1は押すべきキーの回数を持たないため）
 * @param records 保存した記録（並びは問わない）
 * @param keys 苦手キー（weakKeysFrom の key）
 */
export function weakKeyTrends(records: readonly SessionRecord[], keys: readonly string[]): WeakKeyTrend[] {
  const v2 = records
    .filter((record): record is SessionRecordV2 => record.version === 2)
    .sort((a, b) => a.playedAt - b.playedAt);
  const recent = v2.slice(-PROGRESS_WINDOW);
  const previous = v2.slice(-PROGRESS_WINDOW * 2, -PROGRESS_WINDOW);
  return keys.map((key) => ({
    key,
    recentRate: keyMissRate(recent, key),
    previousRate: previous.length === 0 ? null : keyMissRate(previous, key),
  }));
}
