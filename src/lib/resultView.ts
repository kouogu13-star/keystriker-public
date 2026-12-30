// 成績（SessionStats）を、画面に並べる「項目名と値」の行に直す。
// 数の整え方（小数1桁、値が無いときの「—」）をここに集めて、単体テストで確かめる。

import type { BattleSummary } from "./battleRace";
import { GROWING_MAX_REACTION_MS, grownSinceFirst, type GrowthChange, type GrowthJourney } from "./growingCpu";
import type { Messages } from "./messages";
import { formatTenths, msToTenths, type RaceResult } from "./raceResult";
import { formatOneDecimal, type SessionStats } from "./stats";

export interface ResultRow {
  /** 行の識別子（React の key に使う） */
  readonly id:
    | "time"
    | "reaction"
    | "wpm"
    | "accuracy"
    | "miss"
    | "weakHits"
    | "player"
    | "cpu"
    | "gap"
    | "growth"
    | "rank"
    | "comboAttacks"
    | "guard"
    | "attackGain"
    | "rushLoss";
  readonly label: string;
  readonly value: string;
}

/** 結果の数の文字を、数の部分とそれ以外（単位や括弧）に分けたもの */
export interface TextPart {
  readonly text: string;
  /** 数の部分か（数字と小数点） */
  readonly numeric: boolean;
}

/**
 * 「13 回」「38.0 秒」「87.6%」のような文字を、数とそれ以外に分ける。
 * 数は太い見出しの字（Dela Gothic One）で、単位は本文の字で出すため。
 * 見出しの字だと「回」の中の四角が潰れて ■ に見えた（2026-11-29、おぐこうの試遊。Claude Code の調べ）
 */
export function splitNumbers(text: string): TextPart[] {
  return text
    .split(/([0-9][0-9.,]*)/u)
    .filter((part) => part !== "")
    .map((part) => ({ text: part, numeric: /^[0-9]/u.test(part) }));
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
    // 反応時間は、タイムと同じ 0.1秒単位で出す。WPM（打つ速さ）には入っていない時間なので、別の行にする
    { id: "reaction", label: m.resultReactionLabel, value: m.seconds(formatTenths(msToTenths(stats.reactionMs))) },
    { id: "wpm", label: m.resultWpmLabel, value: formatOneDecimal(stats.wpm, m.notAvailable) },
    { id: "accuracy", label: m.resultAccuracyLabel, value: withUnit(accuracy, m.percent, m) },
    { id: "miss", label: m.resultMissLabel, value: m.times(String(stats.missKeys)) },
  ];
}

/**
 * 結果の「弱点ヒット N 回（ひるみ X 秒）」の行（C2）。弱点のかなをミスなしで打ち終えた回数。
 * CPU がもうゴールしていて止まらなかった回や、ひるみの合計の上限に届いた後の回も、打てたことには変わりないので数える。
 * そのため回数だけだと「14回ひるませた」と受け取られやすいので、実際に CPU が止まった時間も並べる
 * （公開前レビュー 3-2、2026-11-07）。時間はタイムと同じ 0.1秒単位
 */
export function buildWeakHitsRow(hits: number, stunMs: number, m: Messages): ResultRow {
  const count = m.times(String(Math.max(0, Math.trunc(hits))));
  const stun = m.weakHitStun(formatTenths(msToTenths(Math.max(0, stunMs))));
  return { id: "weakHits", label: m.resultWeakHitsLabel, value: `${count}${stun}` };
}

/** 稼いだ・取られた時間の文。0.1秒に丸めて 0 なら符号を付けない（「+0.0 秒」は意味が通らないため） */
function signedSeconds(ms: number, sign: (value: string) => string, m: Messages): string {
  const tenths = msToTenths(Math.max(0, ms));
  const value = formatTenths(tenths);
  return tenths === 0 ? m.seconds(value) : sign(value);
}

/**
 * 結果の BATTLE の欄（BATTLE RACE、2026-11-23）。コンボ攻撃の回数、ガードの結果、
 * 攻撃で稼いだ時間、加速で取られた時間（2026-12-20。前は ◆ と攻撃を合わせた「CPU が止まった合計」だった）。
 * おぐこうが遊んで「攻撃されてるかが良く分からない」。攻撃と加速がそれぞれ勝ち負けにどれだけ効いたかを、別々に見せる。
 * 時間はタイムと同じ 0.1秒単位
 */
export function buildBattleRows(summary: BattleSummary, m: Messages): ResultRow[] {
  // CPU がゴールした後にガードの語でミスしたときは、失敗でも加速はしていない。盤面の表示（加速攻撃はなし）とそろえる
  const guard =
    summary.guard === "blocked"
      ? m.resultGuardBlocked
      : summary.guard === "failed"
        ? summary.rushApplied
          ? m.resultGuardFailed
          : m.resultGuardFailedNoRush
        : m.resultGuardNone;
  return [
    {
      id: "comboAttacks",
      label: m.resultComboAttacksLabel,
      value: m.times(String(Math.max(0, Math.trunc(summary.attacks)))),
    },
    { id: "guard", label: m.resultGuardLabel, value: guard },
    { id: "attackGain", label: m.resultAttackGainLabel, value: signedSeconds(summary.attackGainMs, m.secondsGained, m) },
    { id: "rushLoss", label: m.resultRushLossLabel, value: signedSeconds(summary.rushLossMs, m.secondsLost, m) },
  ];
}

/**
 * 勝ち負けの文のすぐ下に出す、攻撃とガードが勝負にどう効いたか（2026-12-30）。
 * 攻撃は「出た」と「効いた」を分ける。効いたかは、下の欄と同じ 0.1 秒の桁に丸めた後で決める
 * （0.04 秒を「0.0 秒足止めした」と書くと、下の欄の 0.0 秒と食い違って見えるため）
 */
export function buildBattleReasons(summary: BattleSummary, m: Messages): string[] {
  const gain = msToTenths(Math.max(0, summary.attackGainMs));
  const loss = msToTenths(Math.max(0, summary.rushLossMs));
  const attack =
    summary.attacks <= 0 ? m.reasonAttackNone : gain > 0 ? m.reasonAttackHit(formatTenths(gain)) : m.reasonAttackNoEffect;
  switch (summary.guard) {
    case "blocked":
      return [attack, summary.rushPrevented ? m.reasonGuardBlocked : m.reasonGuardBlockedLate];
    case "failed":
      if (!summary.rushApplied) {
        return [attack, m.reasonGuardFailedLate];
      }
      return [attack, loss > 0 ? m.reasonGuardFailed(formatTenths(loss)) : m.reasonGuardFailedNoLoss];
    case "pending":
    case "none":
      return [attack];
  }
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

/** 速さの伸びを、符号付きの文字にする（2 → "+2"、0 → "±0"）。遅くなった回は差を出さないので、マイナスは来ない */
function signedDiff(diff: number): string {
  return diff > 0 ? `+${diff}` : "±0";
}

/**
 * 勝負の欄の「成長する CPU」の行。1回遊んで、成長する CPU がどう変わったかを数字で見せる。
 * 勝ち負けの文には混ぜない（強くなった実感を、勝ち負けではなく数字で伝えるため）。
 * - 前も後も作れている: 「38 → 40 WPM（+2）」。遅くなった回は差を出さず「いま 38 WPM」とだけ出す。
 *   最近5回の中央値で決まるので、勝った回でも下がることがあり、「（−2）」と出ると勝ったのに後退したように見えたため（2026-12-29）
 * - この回で初めて作れた: 「40 WPM（ここから成長）」
 * - まだ作れない: 「あと 2 回で強さが決まる」。それまでは試合の最初の3語で速さを合わせる（calibration.ts）
 */
export function buildGrowthRow(change: GrowthChange, m: Messages): ResultRow {
  const { before, after } = change;
  let value: string;
  if (!after.ready) {
    value = m.growingRemaining(String(after.remaining));
  } else if (!before.ready) {
    value = m.growthStarted(String(after.wpm));
  } else if (after.wpm < before.wpm) {
    value = m.growingNow(String(after.wpm));
  } else {
    value = m.wpmValue(`${before.wpm} → ${after.wpm}`) + m.growthChange(signedDiff(after.wpm - before.wpm));
  }
  return { id: "growth", label: m.raceGrowthLabel, value };
}

/** この回で成長する CPU が育ったか。育った回だけ、行を目立たせる */
export function hasGrown(change: GrowthChange): boolean {
  return change.before.ready && change.after.ready && change.after.wpm > change.before.wpm;
}

/** 育った道のり（soFar）と、次に育つ条件（next）の文。強さがまだ決まっていなければ null。出会ったときより育っていない間は、道のりを出さない */
export function buildJourneyNotes(
  journey: GrowthJourney | null,
  m: Messages,
): { readonly soFar: string | null; readonly next: string } | null {
  if (journey === null) {
    return null;
  }
  const diff = grownSinceFirst(journey);
  return {
    soFar: diff > 0 ? m.growthSinceFirst(String(journey.firstWpm), String(diff)) : null,
    next: m.growthNext(String(journey.matchesToGrow), String(journey.targetWpm)),
  };
}

/** 到達した段位の行。まだ決まっていなければ null。この回で上がったら「昇格！」を付ける */
export function buildRankRow(change: GrowthChange, m: Messages): ResultRow | null {
  const after = change.rank?.after ?? null;
  if (after === null) {
    return null;
  }
  const before = change.rank?.before ?? null;
  const name = m.rankName(String(after));
  return { id: "rank", label: m.rankLabel, value: before !== null && after > before ? m.rankUp(name) : name };
}

/**
 * この回を成長する CPU の計算に数えなかったときに、勝負の欄の下に出す一文。数えた回は null。
 * 理由が出ないと「遊んだのに残り回数が減らない・強さが変わらない」と感じて、続ける気がそがれるため（2026-11-07）。
 * 行の値の後ろに足すと、勝負の欄が狭くて折り返し、項目名まで押しつぶされたので、別の一文にした（画面確認）
 */
export function buildGrowthSkipNote(change: GrowthChange | null, storageFailed: boolean, m: Messages): string | null {
  // 記録を保存できなかった回は、そもそも数えていない（理由は別の「保存できない」の注意で伝える）。保存を待っている間も出さない
  if (change === null || storageFailed) {
    return null;
  }
  if (change.skipped === "slowStart") {
    // 秒数は決まりの値（GROWING_MAX_REACTION_MS）から作る。文に直書きすると、値を変えたときにずれるため
    return m.growthSkippedSlowStart(String(GROWING_MAX_REACTION_MS / 1000));
  }
  if (change.skipped === "noWpm") {
    return m.growthSkippedNoWpm;
  }
  return null;
}
