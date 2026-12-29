// 保存した記録から、勝敗の数と、到達した段位を出す（2026-12-29）。
// 勝負のゲームなのに勝ち負けがどこにも残らず、上達しても成長する CPU も同じだけ速くなるので、強くなった実感が残らなかった。
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

import type { SessionRecord } from "@/types/typing";
import { GROWING_MIN_RECORDS, GROWING_RECENT_COUNT, isUsableForGrowth, median } from "./growingCpu";
import { typingWpm } from "./sessionRecord";

/** 勝敗の数 */
export interface WinLoss {
  readonly wins: number;
  readonly losses: number;
  readonly draws: number;
}

/** 勝敗を数える。勝敗を残す前（2026-12-29 より前）の記録は、正確に分からないので数えない。1件も無ければ null */
export function winLossOf(records: readonly SessionRecord[]): WinLoss | null {
  const count = { win: 0, lose: 0, draw: 0 };
  for (const record of records) {
    if (record.result !== undefined) {
      count[record.result.outcome] += 1;
    }
  }
  return count.win + count.lose + count.draw === 0
    ? null
    : { wins: count.win, losses: count.lose, draws: count.draw };
}

/** 段位の刻み（WPM） */
export const RANK_STEP_WPM = 10;

/**
 * 到達した段位（10 WPM 刻み。43 WPM なら 40）。まだ決められないか、10 WPM に届いていなければ null（「0 WPM 級」とは出さない）。
 * 成長する CPU と同じ「最近5回の中央値」を、記録の最初から順に出し、いちばん高かったところで決める。
 * 中央値なので1回のまぐれでは上がらず、いちばん高いところを使うので、調子の悪い日にも下がらない。
 * @param records 保存した記録（古い順）
 */
export function rankOf(records: readonly SessionRecord[]): number | null {
  const wpms = records
    .filter(isUsableForGrowth)
    .map((record) => typingWpm(record))
    .filter((wpm): wpm is number => wpm !== null);
  let best: number | null = null;
  for (let end = GROWING_MIN_RECORDS; end <= wpms.length; end += 1) {
    const middle = median(wpms.slice(Math.max(0, end - GROWING_RECENT_COUNT), end));
    if (middle !== null && (best === null || middle > best)) {
      best = middle;
    }
  }
  return best === null || best < RANK_STEP_WPM ? null : Math.floor(best / RANK_STEP_WPM) * RANK_STEP_WPM;
}
