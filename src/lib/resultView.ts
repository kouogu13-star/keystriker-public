// 成績（SessionStats）を、画面に並べる「項目名と値」の行に直す。
// 数の整え方（小数1桁、値が無いときの「—」）をここに集めて、単体テストで確かめる。

import type { Messages } from "./messages";
import { formatOneDecimal, type SessionStats } from "./stats";

export interface ResultRow {
  /** 行の識別子（React の key に使う） */
  readonly id: "time" | "wpm" | "accuracy" | "miss";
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
  const seconds = formatOneDecimal(stats.elapsedMs / 1000, m.notAvailable);
  const accuracy = formatOneDecimal(stats.accuracy === null ? null : stats.accuracy * 100, m.notAvailable);
  return [
    { id: "time", label: m.resultTimeLabel, value: withUnit(seconds, m.seconds, m) },
    { id: "wpm", label: m.resultWpmLabel, value: formatOneDecimal(stats.wpm, m.notAvailable) },
    { id: "accuracy", label: m.resultAccuracyLabel, value: withUnit(accuracy, m.percent, m) },
    { id: "miss", label: m.resultMissLabel, value: m.times(String(stats.missKeys)) },
  ];
}
