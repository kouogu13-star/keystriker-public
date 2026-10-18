// CPU との勝ち負けと、差の秒数を決める。
//
// 決まり（おぐこう確定 2026-10-17）
// - 2つのタイムを先に0.1秒単位の整数（4.24秒 → 42）に丸め、その整数どうしで差を出す。
//   画面に出る2つのタイム（4.2 秒 / 3.5 秒）と差（0.7 秒）を必ず一致させるため。
//   小数のまま引くと 5.3 − 3.3 が 1.9999… になり、2秒の境目を正しく判定できないため
// - 同着（差が 0）と、2秒の境目の判定も、この整数で行う
// - 時刻は performance.now の時計（PerfMs）だけを受け取る。打鍵ログの Date.now を渡すと型エラーになる

import { elapsedMsBetween, type PerfMs } from "./raceClock";

/** 負けを「惜しい」と「打ち切れたことをほめる」に分ける差（0.1秒単位。20 = 2.0秒、AI仮置きの境目） */
export const FAR_GAP_TENTHS = 20;

/** 勝ち負け。負けは、差が2秒未満（loseClose）と2秒以上（loseFar）に分ける */
export type RaceOutcome = "win" | "draw" | "loseClose" | "loseFar";

export interface RaceResult {
  readonly outcome: RaceOutcome;
  /** 自分のタイム（0.1秒単位の整数。42 = 4.2秒） */
  readonly playerTenths: number;
  /** CPU のタイム（0.1秒単位の整数） */
  readonly cpuTenths: number;
  /** 差の大きさ（0.1秒単位の整数。勝っても負けても正の数か 0） */
  readonly gapTenths: number;
}

/** ミリ秒を、0.1秒単位の整数に四捨五入する（4240 → 42、3460 → 35）。マイナスや数でない値は 0 */
export function msToTenths(ms: number): number {
  if (!Number.isFinite(ms)) {
    return 0;
  }
  return Math.round(Math.max(0, ms) / 100);
}

/** 0.1秒単位の整数を、小数1桁の文字にする（42 → "4.2"）。整数のまま割って作るので、小数の誤差が出ない */
export function formatTenths(tenths: number): string {
  const whole = Math.max(0, Math.trunc(tenths));
  return `${Math.floor(whole / 10)}.${whole % 10}`;
}

/**
 * 勝ち負けを決める。
 * @param zeroAt カウントダウンが 0 になった時刻
 * @param playerFinishAt 自分が打ち切ったキーを押した時刻（event.timeStamp）
 * @param cpuFinishMs CPU が打ち切るまでのミリ秒（cpuRival.ts の cpuFinishMs）
 */
export function raceResult(zeroAt: PerfMs, playerFinishAt: PerfMs, cpuFinishMs: number): RaceResult {
  const playerTenths = msToTenths(elapsedMsBetween(zeroAt, playerFinishAt));
  const cpuTenths = msToTenths(cpuFinishMs);
  // 丸めた整数どうしで引く（小数のまま引かない）
  const diff = playerTenths - cpuTenths;
  let outcome: RaceOutcome;
  if (diff < 0) {
    outcome = "win";
  } else if (diff === 0) {
    outcome = "draw";
  } else {
    outcome = diff >= FAR_GAP_TENTHS ? "loseFar" : "loseClose";
  }
  return { outcome, playerTenths, cpuTenths, gapTenths: Math.abs(diff) };
}
