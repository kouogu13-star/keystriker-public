// 成績（SessionStats）を、画面に並べる「項目名と値」の行に直す。
// 数の整え方（小数1桁、値が無いときの「—」）をここに集めて、単体テストで確かめる。

import type { Messages } from "./messages";
import { formatTenths, msToTenths, type RaceResult } from "./raceResult";
import { formatOneDecimal, type SessionStats } from "./stats";

export interface ResultRow {
  /** 行の識別子（React の key に使う） */
  readonly id: "time" | "wpm" | "accuracy" | "miss" | "player" | "cpu" | "gap";
  readonly label: string;
  readonly value: string;
}

/**
 * 値に単位を付ける。値が無いとき（「—」）は単位を付けない。
 * 「— 秒」や「—%」のような、意味の通らない表示を防ぐため。
 */
function withUnit(formatted: string, unit: (value: string) => string, m: Messages): string {
  return formatted === m.notAvailable ? formatted : unit(formatted);
}

export function buildResultRows(stats: SessionStats, m: Messages): ResultRow[] {
  // タイムは、勝負の欄（buildRaceSummary）と同じ丸め方（0.1秒単位の整数）で出す。
  // 丸め方が違うと、同じタイムが2か所で違って見えることがあるため
  const seconds = formatTenths(msToTenths(stats.elapsedMs));
  const accuracy = formatOneDecimal(stats.accuracy === null ? null : stats.accuracy * 100, m.notAvailable);
  return [
    { id: "time", label: m.resultTimeLabel, value: m.seconds(seconds) },
    { id: "wpm", label: m.resultWpmLabel, value: formatOneDecimal(stats.wpm, m.notAvailable) },
    { id: "accuracy", label: m.resultAccuracyLabel, value: withUnit(accuracy, m.percent, m) },
    { id: "miss", label: m.resultMissLabel, value: m.times(String(stats.missKeys)) },
  ];
}

/** CPU との勝負の欄に出すもの。勝ち負けの文と、タイム・差の行 */
export interface RaceSummary {
  readonly message: string;
  readonly rows: readonly ResultRow[];
}

export function buildRaceSummary(result: RaceResult, m: Messages): RaceSummary {
  const gap = formatTenths(result.gapTenths);
  // 勝ち負けごとの文。Record にしておくと、勝ち負けの種類を足したのに文を書き忘れたとき、型エラーで気づける
  const messages: Record<RaceResult["outcome"], string> = {
    win: m.raceWin(gap),
    draw: m.raceDraw,
    loseClose: m.raceLoseClose(gap),
    loseFar: m.raceLoseFar(gap),
  };
  return {
    message: messages[result.outcome],
    rows: [
      { id: "player", label: m.racePlayerLabel, value: m.seconds(formatTenths(result.playerTenths)) },
      { id: "cpu", label: m.raceCpuLabel, value: m.seconds(formatTenths(result.cpuTenths)) },
      { id: "gap", label: m.raceGapLabel, value: m.seconds(gap) },
    ],
  };
}
