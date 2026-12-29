// 成長する CPU の強さを、保存した記録から決める（おぐこう確定 2026-10-21・2026-10-23）。
// - 最近5回の「反応時間」の中央値の時刻に1キー目を押し、最近5回の「打つ速さ（WPM）」の中央値で進む
// - どの速さで遊んだ回も入れる。自分の速さは、相手の CPU の速さとは関係ないため
// - 使える記録が3回より少ないうちは、まだ成長する CPU を作らない（試合の最初の3語で速さを合わせる。calibration.ts）
// - WPM は整数、反応時間は 0.1秒単位に丸める。画面に出す値と、実際に走る値を同じにするため
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

import type { SessionRecord } from "@/types/typing";
import { msToTenths } from "./raceResult";
import { typingWpm } from "./sessionRecord";

/** 何回分の記録から決めるか */
export const GROWING_RECENT_COUNT = 5;
/** 成長する CPU を作るのに要る、使える記録の数 */
export const GROWING_MIN_RECORDS = 3;
/**
 * 反応時間がこれ（ミリ秒）を超えた記録は、保存はするが計算には使わない。
 * 競走中にタブを離れた回などで、CPU が極端に遅くなるのを防ぐため（おぐこう確定 2026-10-23）
 */
export const GROWING_MAX_REACTION_MS = 3000;

export type GrowingCpu =
  | {
      readonly ready: true;
      /** 打つ速さ（整数の WPM） */
      readonly wpm: number;
      /** 0 から1キー目を押すまでのミリ秒（0.1秒単位に丸めた値。400 など） */
      readonly reactionMs: number;
    }
  | {
      readonly ready: false;
      /** あと何回遊べば作れるか */
      readonly remaining: number;
    };

/**
 * その回の記録を、成長する CPU の計算に数えなかった理由。
 * - slowStart: スタートから1キー目まで GROWING_MAX_REACTION_MS より長くかかった
 * - noWpm: 打つ速さが測れなかった
 */
export type GrowthSkipReason = "slowStart" | "noWpm";

/** 1回遊んだ前と後の、成長する CPU の強さ（結果の欄で、変わり方を見せる） */
export interface GrowthChange {
  readonly before: GrowingCpu;
  readonly after: GrowingCpu;
  /**
   * この回を数えなかったときの理由。数えたときは null。
   * 画面に理由が出ないと「遊んだのに残り回数が減らない」と感じて、続ける気がそがれるため（公開先の確認、2026-11-07）
   */
  readonly skipped: GrowthSkipReason | null;
  /** この回の後の、育った道のり */
  readonly journey?: GrowthJourney | null;
  /** 到達した段位の、この回の前と後（matchRecord.ts の rankOf） */
  readonly rank?: { readonly before: number | null; readonly after: number | null };
}

/** その回の記録を、成長する CPU の計算に数えない理由。数えるなら null */
export function growthSkipReason(record: SessionRecord): GrowthSkipReason | null {
  if (typingWpm(record) === null) {
    return "noWpm";
  }
  if (record.reactionMs > GROWING_MAX_REACTION_MS) {
    return "slowStart";
  }
  return null;
}

/** 成長する CPU の計算に使える記録か。打つ速さが測れて、反応時間が長すぎないもの */
export function isUsableForGrowth(record: SessionRecord): boolean {
  return growthSkipReason(record) === null;
}

/** 中央値。数が偶数なら、まん中の2つの平均。空なら null */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle];
  const lower = sorted[sorted.length % 2 === 0 ? middle - 1 : middle];
  if (upper === undefined || lower === undefined) {
    return null;
  }
  return (lower + upper) / 2;
}

/**
 * 記録から、成長する CPU の強さを決める。
 * @param records 保存した記録。古い順（後ろほど新しい）に並んでいること（SessionRepository の findAll の順）
 */
export function growingCpuFrom(records: readonly SessionRecord[]): GrowingCpu {
  // 使える記録だけを残してから、新しい方の5回を取る。
  // 先に5回を取ってから外すと、外れた分だけ回数が足りなくなるため
  const usable = records.filter(isUsableForGrowth);
  if (usable.length < GROWING_MIN_RECORDS) {
    return { ready: false, remaining: GROWING_MIN_RECORDS - usable.length };
  }
  const recent = usable.slice(-GROWING_RECENT_COUNT);
  const wpms: number[] = [];
  for (const record of recent) {
    const wpm = typingWpm(record);
    if (wpm !== null) {
      wpms.push(wpm);
    }
  }
  const wpmMedian = median(wpms);
  const reactionMedian = median(recent.map((record) => record.reactionMs));
  if (wpmMedian === null || reactionMedian === null) {
    // isUsableForGrowth で WPM が測れるものだけを残しているので、ここには来ない想定
    return { ready: false, remaining: GROWING_MIN_RECORDS };
  }
  return {
    ready: true,
    // 0 WPM の CPU は走れないので、どんなに遅くても 1 にする
    wpm: Math.max(1, Math.round(wpmMedian)),
    reactionMs: msToTenths(reactionMedian) * 100,
  };
}

/** 成長する CPU がこれまでにどれだけ育ったかと、次に育つ条件（結果とスタート画面で見せる。2026-12-29） */
export interface GrowthJourney {
  /** 強さが初めて決まったときの WPM */
  readonly firstWpm: number;
  /** この速さ（WPM）以上で打つと育つ */
  readonly targetWpm: number;
  /** targetWpm 以上で、あと何回打てば育つか */
  readonly matchesToGrow: number;
}

/**
 * 強さは最近の回の中央値なので、1回速く打っても変わらないことがある。何をすれば育つのかが画面から分からず、
 * 「成長しているか分かりづらい」とおぐこうが感じたので、次に育つ速さと回数を計算して見せる。
 * 速さは反応時間を除いた打つ速さで比べる。まだ強さが決まっていなければ null
 */
export function growthJourneyOf(records: readonly SessionRecord[]): GrowthJourney | null {
  const usable = records.filter(isUsableForGrowth);
  const first = growingCpuFrom(usable.slice(0, GROWING_MIN_RECORDS));
  const now = growingCpuFrom(usable);
  if (!first.ready || !now.ready) {
    return null;
  }
  const targetWpm = now.wpm + 1;
  const wpms = usable.slice(-GROWING_RECENT_COUNT).flatMap((record) => typingWpm(record) ?? []);
  let matchesToGrow = 1;
  for (; matchesToGrow < GROWING_RECENT_COUNT; matchesToGrow += 1) {
    const next = [...wpms, ...Array.from({ length: matchesToGrow }, () => targetWpm)].slice(-GROWING_RECENT_COUNT);
    if (Math.round(median(next) ?? 0) >= targetWpm) {
      break;
    }
  }
  return { firstWpm: first.wpm, targetWpm, matchesToGrow };
}

/** 出会ったときから、いままでに育った WPM。遅くなっていればマイナス */
export function grownSinceFirst(journey: GrowthJourney): number {
  return journey.targetWpm - 1 - journey.firstWpm;
}

/** 次の試合の始まりに出す「CPU が成長した」の知らせ。育っていなければ null。from が null なら、強さが初めて決まったとき */
export interface GrowthNews {
  readonly from: number | null;
  readonly to: number;
}

export function growthNewsOf(change: GrowthChange | null): GrowthNews | null {
  if (change === null || !change.after.ready) {
    return null;
  }
  if (!change.before.ready) {
    return { from: null, to: change.after.wpm };
  }
  return change.after.wpm > change.before.wpm ? { from: change.before.wpm, to: change.after.wpm } : null;
}
