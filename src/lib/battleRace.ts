// BATTLE RACE（タイピングレースに攻撃と防御を足した試合）のルール。画面に依存しない純粋な関数にして、単体テストで確かめる。
// 決まり（おぐこう確定 2026-11-23。数値は試作用の仮置きで、遊んでから見直す）:
//   - 基本は通常レースと同じ。10語を CPU より先に打ち切った方の勝ち
//   - コンボ攻撃: 語をミス1回までで打ち切るとコンボが1つ増え、3つたまるたびに CPU が 0.5秒ひるむ（3・6・9語目…）。
//     1語で2回目のミスをした瞬間にコンボは 0 に戻る（2026-11-29 に「ミスなし」から広げた。COMBO_MISSES_ALLOWED）
//   - 苦手キーの ◆ は、1回 0.2秒は通常レースと同じ。◆ だけの合計は、通常レースは 1.0秒まで、BATTLE RACE は 0.5秒まで
//   - ひるみの合計は、◆ とコンボ攻撃を合わせて 1.5秒まで。◆ を使い切った人にも、コンボ攻撃が2回（0.5秒 × 2）は効くように、
//     BATTLE RACE の ◆ の上限を 0.5秒に下げた（2026-12-04。◆ が 1.0秒だと、使い切った人にはコンボ攻撃が1回しか効かなかった）。
//     合計の上限 1.5秒は変えない（◆ を打たない人の効き方は今までと同じ）
//     （0.15秒・合計 1.0秒の案だと、CPU 40 WPM で 0.5キー分しか止まらず、画面で見えなかった）
//   - CPU の加速攻撃: 1試合に1回。ガードする語を試合の最初に決めて見せておき、その1つ前の語で「次に来る」と予告する。
//     ガードの語は、ミス1回までなら打ち切ればガード成功。2回目のミスの瞬間にガード失敗で、そこから CPU が3秒間（12打ぶん）1.3倍の速さで進む
//     （はじめは「ミスなし」だったが、ミスの多い人はガードに7割前後失敗し、通常レースより勝てなくなる試算になったため、
//      ミス1回までに広げた。おぐこうが判断を任せた、2026-11-23）
//   - 攻撃も防御も、自分のキー入力や判定は止めない・遅らせない（変えるのは CPU の進み方だけ）。攻撃や防御のための別のキーも無い
//   - ひるみと加速の秒数は CPU が 48 WPM のとき。ほかの速さでは、同じ打数ぶんになるよう伸び縮みさせる（effectScale、2026-12-29）
// 通常レース（mode が "race"）の CPU の止まり方は、今までの stunIntervals と同じ結果になる（matchStuns）。

import type { GameMode } from "@/types/typing";
import { WEAK_POINT_STUN_MS, WEAK_POINT_STUN_TOTAL_CAP_MS } from "./cpuSpeed";
import { stunIntervals, stunIntervalsOf, totalStunMs, type RushInterval, type StunInterval } from "./cpuRival";

/** コンボ攻撃が出る、コンボに数えた語の数（3語ごと） */
export const COMBO_WORDS_PER_ATTACK = 3;
/**
 * コンボに数える語で許すミスの数。これを超えたら（1 なら2回目のミスで）コンボは 0 に戻る。
 * はじめは「ミスなし」だったが、正確さ 87.6% のおぐこうの試し打ちでコンボ攻撃が1回も出ず、
 * 攻撃がほぼ見えないルールになっていたため、ガードと同じ「ミス1回まで」にそろえた（2026-11-29）
 */
export const COMBO_MISSES_ALLOWED = 1;
/**
 * ひるみと加速の時間の基準にする CPU の速さ（WPM）。下の時間は、どれもこの速さの CPU に当てたときのもの（2026-12-29）。
 * 48 WPM は1打が 250ミリ秒なので、0.5秒は2打ぶん、1.5秒は6打ぶん。
 * 前はどの速さの CPU にも同じ秒数だったので、14秒で終わる速い人には1割、70秒かかる人には2% しか効かず、
 * 成長する CPU に勝てる割合が、打つ速さで大きく違っていた。CPU の速さに合わせて伸び縮みさせ、同じ打数ぶん効くようにする
 */
export const EFFECT_BASE_WPM = 48;
/** 伸び縮みの範囲（倍）。極端に遅い・速い CPU で、長すぎて止まって見えたり、短すぎて気づけなかったりしないように */
export const EFFECT_SCALE_MIN = 0.3;
export const EFFECT_SCALE_MAX = 6;

/**
 * その速さの CPU に当てるときの、ひるみと加速の時間の倍率。
 * 0.01 きざみにする。0.2秒・0.5秒・1.5秒などに掛けた長さがどれも整数のミリ秒になり、
 * 上限までの残りに数ミリ秒の端数が出ない（端数が残ると、CPU がほとんど止まらないのに「ひるんだ」と出ていた）
 */
export function effectScale(cpuWpm: number): number {
  const scale = EFFECT_BASE_WPM / cpuWpm;
  return Number.isFinite(scale)
    ? Math.round(Math.min(EFFECT_SCALE_MAX, Math.max(EFFECT_SCALE_MIN, scale)) * 100) / 100
    : 1;
}

/** コンボ攻撃1回で CPU がひるむ時間（ミリ秒。EFFECT_BASE_WPM のとき。2打ぶん） */
export const COMBO_ATTACK_STUN_MS = 500;
/** BATTLE RACE で CPU がひるむ時間の合計の上限（◆ とコンボ攻撃を合わせて。ミリ秒） */
export const BATTLE_STUN_TOTAL_CAP_MS = 1500;
/**
 * BATTLE RACE で、◆（苦手キー）だけで CPU がひるむ時間の合計の上限（ミリ秒。通常レースは cpuSpeed.ts の 1000 のまま）。
 * 合計の上限 1.5秒との差（1000）が、コンボ攻撃2回分（COMBO_ATTACK_STUN_MS × 2）になる
 */
export const BATTLE_WEAK_STUN_TOTAL_CAP_MS = 500;
/** ガードに失敗したときに CPU が加速する時間（ミリ秒） */
export const CPU_RUSH_MS = 3000;
/** 加速している間の CPU の速さの倍率 */
export const CPU_RUSH_RATE = 1.3;
/** ガードの語で許すミスの数。これを超えたら（1 なら2回目のミスで）ガード失敗 */
export const GUARD_MISSES_ALLOWED = 1;
/** ガードする語を選ぶ範囲（0 始まり）。10語の試合なら 4〜7語目。予告を出すため、1語目にはしない */
export const GUARD_WORD_EARLIEST = 3;
export const GUARD_WORD_LATEST = 6;

/**
 * ガードする語（0 始まり）を選ぶ。選べる語が無い短い試合では null（加速攻撃なし）。
 * @param wordCount 試合の語の数
 * @param random 0 以上 1 未満の数を返す関数（ふつうは Math.random。テストでは決まった値を渡す）
 */
export function pickGuardWord(wordCount: number, random: () => number): number | null {
  const first = Math.max(1, GUARD_WORD_EARLIEST);
  const last = Math.min(GUARD_WORD_LATEST, wordCount - 1);
  if (!Number.isInteger(wordCount) || last < first) {
    return null;
  }
  const roll = random();
  // 範囲の外の数や数でない値が来ても、選べる語の中に収める
  const unit = Number.isFinite(roll) ? Math.min(Math.max(roll, 0), 1 - Number.EPSILON) : 0;
  return first + Math.floor(unit * (last - first + 1));
}

/** ガードの結果。pending はまだ（予告の前・予告中・ガードの語を打っている途中） */
export type GuardResult = "pending" | "blocked" | "failed";

/** 1試合のバトルの状態 */
export interface BattleState {
  /** ミス COMBO_MISSES_ALLOWED 回までで打ち切った語が、いま何語続いているか */
  readonly combo: number;
  /**
   * いま打っている語を打ち始めたときの combo。語を打ち切ったときにだけ変わる。
   * コンボの文（あと何語で攻撃か）は、1語の間に変わらないよう、これから作る（ミスで combo が 0 に戻っても文は動かさない）
   */
  readonly wordStartCombo: number;
  /** いま打っている語が、まだコンボに数えられるか（ミスが許す数を超えていないか） */
  readonly wordClean: boolean;
  /** いま打っている語でミスした回数 */
  readonly wordMisses: number;
  /** コンボ攻撃が出た回数（CPU がもうゴールしていて効かなかった回も数える） */
  readonly attacks: number;
  /** ガードする語（0 始まり）。加速攻撃の無い試合は null */
  readonly guardWord: number | null;
  readonly guard: GuardResult;
  /** ガードの語でミスした回数（GUARD_MISSES_ALLOWED を超えたらガード失敗） */
  readonly guardMisses: number;
}

/** 試合の最初の状態 */
export function startBattle(guardWord: number | null): BattleState {
  return { combo: 0, wordStartCombo: 0, wordClean: true, wordMisses: 0, attacks: 0, guardWord, guard: "pending", guardMisses: 0 };
}

/** 判定に回した1キーの結果 */
export interface BattleKey {
  /** キーを押したときに打っていた語（0 始まり） */
  readonly wordIndex: number;
  readonly isCorrect: boolean;
  /** このキーで語を打ち切ったか */
  readonly wordFinished: boolean;
}

/** 1キーを受けた後の状態と、このキーで起きたこと */
export interface BattleStep {
  readonly state: BattleState;
  /** このキーでコンボ攻撃が出た */
  readonly attack: boolean;
  /** このキーでガードに失敗した（CPU の加速攻撃が始まる） */
  readonly guardFailed: boolean;
  /** このキーでガードに成功した */
  readonly guardBlocked: boolean;
}

/**
 * 1キーを受けて、コンボとガードを進める。
 * ガードの成功・失敗は1試合に1回だけ決まる（決まった後のミスや打ち切りでは、もう何も起きない）
 */
export function battleStep(state: BattleState, key: BattleKey): BattleStep {
  let next = state;
  let attack = false;
  let guardFailed = false;
  let guardBlocked = false;
  const onGuardWord = state.guardWord !== null && key.wordIndex === state.guardWord && state.guard === "pending";
  if (!key.isCorrect) {
    // 1語で許すミスの数を超えた瞬間にコンボは 0 に戻り、この語はもうコンボに数えない
    const wordMisses = next.wordMisses + 1;
    next = { ...next, wordMisses };
    if (wordMisses > COMBO_MISSES_ALLOWED) {
      next = { ...next, combo: 0, wordClean: false };
    }
    if (onGuardWord) {
      // ガードの語のミスは数えて、許す数を超えた瞬間にガード失敗
      const guardMisses = next.guardMisses + 1;
      next = { ...next, guardMisses };
      if (guardMisses > GUARD_MISSES_ALLOWED) {
        next = { ...next, guard: "failed" };
        guardFailed = true;
      }
    }
  }
  if (key.wordFinished) {
    if (next.wordClean) {
      const combo = next.combo + 1;
      attack = combo % COMBO_WORDS_PER_ATTACK === 0;
      next = { ...next, combo, attacks: next.attacks + (attack ? 1 : 0) };
    }
    // ガードの語を、許す数までのミスで打ち切ったらガード成功（ミスなしでなくてよい）
    if (onGuardWord && next.guard === "pending") {
      next = { ...next, guard: "blocked" };
      guardBlocked = true;
    }
    // 次の語は、まっさらな状態から
    next = { ...next, wordStartCombo: next.combo, wordClean: true, wordMisses: 0 };
  }
  return { state: next, attack, guardFailed, guardBlocked };
}

/** 次のコンボ攻撃まで、あと何語（ミス1回までで）打ち切ればよいか（1〜3） */
export function wordsToNextAttack(combo: number): number {
  const filled = ((Math.trunc(combo) % COMBO_WORDS_PER_ATTACK) + COMBO_WORDS_PER_ATTACK) % COMBO_WORDS_PER_ATTACK;
  return COMBO_WORDS_PER_ATTACK - filled;
}

/**
 * ガードの見せ方。
 * - none: 加速攻撃の無い試合
 * - upcoming: まだ先（「◯語目に加速攻撃が来る」）
 * - warning: いまの語の次がガードの語（予告）
 * - active: いまガードの語を打っている
 * - blocked / failed: 結果が決まった
 */
export type GuardPhase = "none" | "upcoming" | "warning" | "active" | "blocked" | "failed";

export function guardPhase(state: BattleState, wordIndex: number): GuardPhase {
  if (state.guardWord === null) {
    return "none";
  }
  if (state.guard === "blocked") {
    return "blocked";
  }
  if (state.guard === "failed") {
    return "failed";
  }
  if (wordIndex === state.guardWord) {
    return "active";
  }
  if (wordIndex === state.guardWord - 1) {
    return "warning";
  }
  // ガードの語を過ぎても pending のままなのは、ふつうは起きない（打ち切った時点で blocked になる）
  return wordIndex < state.guardWord ? "upcoming" : "none";
}

/**
 * ガードの欄に出す文の種類（BattleBar がこれを文言に直す）。
 * CPU がゴールした後は、加速攻撃はもう来ない。ゴールした後にガードの語でミスしても加速はしないので、
 * 「加速した」とは出さず cpuFinished にする（Claude Code のレビュー、2026-11-23）
 */
export type GuardView =
  | "none"
  | "upcoming"
  | "warning"
  | "active"
  | "activeLastChance"
  | "blocked"
  | "failedRushing"
  | "failed"
  | "cpuFinished";

export interface GuardStatus {
  /** ガードの語でミスした回数。許す数まで使い切ったら「もうミスできない」と出す */
  readonly guardMisses: number;
  /** CPU がもうゴールしたか */
  readonly cpuFinished: boolean;
  /** ガードに失敗して、実際に CPU が加速したか */
  readonly rushApplied: boolean;
  /** いま CPU が加速しているか */
  readonly cpuRushing: boolean;
}

export function guardView(phase: GuardPhase, status: GuardStatus): GuardView {
  if (status.cpuFinished && (phase === "upcoming" || phase === "warning" || phase === "active")) {
    return "cpuFinished";
  }
  if (phase === "failed") {
    if (!status.rushApplied) {
      return "cpuFinished";
    }
    return status.cpuRushing ? "failedRushing" : "failed";
  }
  if (phase === "active" && status.guardMisses >= GUARD_MISSES_ALLOWED) {
    return "activeLastChance";
  }
  return phase;
}

/** コンボ攻撃が効いたかと、その理由。hit = CPU が止まった、capped = ひるみの上限で増えなかった、cpuFinished = CPU がもうゴールしていた */
export type AttackResult = "hit" | "capped" | "cpuFinished";

/**
 * CPU が止まったと言える、いちばん短い時間（ミリ秒）。攻撃で延びたのがこれより短いときは、上限で効かなかったと伝える。
 * ◆ のひるみが重なると、上限までの残りが半端に少なくなることがあるため
 */
export const VISIBLE_STUN_MS = 50;

/**
 * コンボ攻撃の結果を決める。
 * @param cpuRunning 攻撃が出た時刻に、CPU がまだゴールしていないか
 * @param stunBeforeMs 攻撃を足す前の、止まる時間の合計
 * @param stunAfterMs 攻撃を足した後の、止まる時間の合計（上限に届いていれば増えない）
 */
export function attackResult(cpuRunning: boolean, stunBeforeMs: number, stunAfterMs: number): AttackResult {
  if (!cpuRunning) {
    return "cpuFinished";
  }
  return stunAfterMs - stunBeforeMs >= VISIBLE_STUN_MS ? "hit" : "capped";
}

/** ◆（苦手キー）だけで止まる時間の合計の上限（試合の種類ごと）。通常レースは 1.0秒、BATTLE RACE は 0.5秒 */
export function weakStunCapMs(mode: GameMode, scale = 1): number {
  return Math.round((mode === "battle" ? BATTLE_WEAK_STUN_TOTAL_CAP_MS : WEAK_POINT_STUN_TOTAL_CAP_MS) * scale);
}

/** ◆（苦手キー）だけで止まった区間。1回 0.2秒、合計は weakStunCapMs まで */
function weakStuns(mode: GameMode, weakStartsMs: readonly number[], scale: number): StunInterval[] {
  return stunIntervals(weakStartsMs, WEAK_POINT_STUN_MS * scale, weakStunCapMs(mode, scale));
}

/**
 * 試合で CPU が止まっている区間。
 * 通常レースは ◆ だけ（今までと同じ計算）。BATTLE RACE は、上限（0.5秒）をかけた ◆ の区間とコンボ攻撃を重ね、合計を 1.5秒までにする
 * @param weakStartsMs ◆ をミスなしで打ち終えた時刻（0 からのミリ秒）
 * @param attackStartsMs コンボ攻撃が出た時刻（0 からのミリ秒）。通常レースでは使わない
 * @param scale 時間の倍率（effectScale）
 */
export function matchStuns(
  mode: GameMode,
  weakStartsMs: readonly number[],
  attackStartsMs: readonly number[],
  scale = 1,
): StunInterval[] {
  const weak = weakStuns(mode, weakStartsMs, scale);
  if (mode !== "battle") {
    return weak;
  }
  return stunIntervalsOf(
    [
      ...weak.map((stun) => ({ startMs: stun.startMs, lengthMs: stun.endMs - stun.startMs })),
      ...attackStartsMs.map((startMs) => ({ startMs, lengthMs: COMBO_ATTACK_STUN_MS * scale })),
    ],
    Math.round(BATTLE_STUN_TOTAL_CAP_MS * scale),
  );
}

/** ◆ だけで止まった時間の合計（◆ の上限をかけた後）。◆ を ◇ に変えるかの判定に使う */
export function weakStunTotalMs(mode: GameMode, weakStartsMs: readonly number[], scale = 1): number {
  return totalStunMs(weakStuns(mode, weakStartsMs, scale));
}

/**
 * ◆ を使い切ったか（◇ にして、もう効かないことを伝える）。
 * ◆ だけの合計が、その試合の ◆ の上限（通常レース 1.0秒、BATTLE RACE 0.5秒）に届いたとき。
 * BATTLE RACE では、◆ とコンボ攻撃を合わせた合計が 1.5秒に届いたときも
 */
export function weakPointsSpent(mode: GameMode, weakStunMs: number, stuns: readonly StunInterval[], scale = 1): boolean {
  if (weakStunMs >= weakStunCapMs(mode, scale)) {
    return true;
  }
  return mode === "battle" && totalStunMs(stuns) >= Math.round(BATTLE_STUN_TOTAL_CAP_MS * scale);
}

/** ひるみの合計の上限（試合の種類ごと） */
export function stunCapMs(mode: GameMode): number {
  return mode === "battle" ? BATTLE_STUN_TOTAL_CAP_MS : WEAK_POINT_STUN_TOTAL_CAP_MS;
}

/**
 * ◆ で実際に止まった区間。◆ の区間のうち、試合で本当に止まっていた区間と重なる部分だけ。
 * BATTLE RACE で、先にコンボ攻撃が合計の上限を使い切ると、後の ◆ は切られて効かない。その分をここで落とす。
 * ◆ の区間どうしも、試合の区間どうしも重ならないので、重なった部分を並べるだけで二重に数えない
 */
export function appliedWeakStuns(
  mode: GameMode,
  weakStartsMs: readonly number[],
  stuns: readonly StunInterval[],
  scale = 1,
): StunInterval[] {
  const applied: StunInterval[] = [];
  for (const weak of weakStuns(mode, weakStartsMs, scale)) {
    for (const stun of stuns) {
      const startMs = Math.max(weak.startMs, stun.startMs);
      const endMs = Math.min(weak.endMs, stun.endMs);
      if (endMs > startMs) {
        applied.push({ startMs, endMs });
      }
    }
  }
  return applied.sort((a, b) => a.startMs - b.startMs);
}

/** ◆ で実際に止まった時間（BATTLE RACE で、合計の上限に切られた分は数えない） */
export function appliedWeakStunMs(
  mode: GameMode,
  weakStartsMs: readonly number[],
  stuns: readonly StunInterval[],
  scale = 1,
): number {
  return totalStunMs(appliedWeakStuns(mode, weakStartsMs, stuns, scale));
}

/** ガードに失敗した時刻から、CPU が加速する区間を作る（時刻は整数のミリ秒に丸める） */
export function cpuRushFrom(atMs: number, scale = 1): RushInterval {
  const startMs = Math.round(atMs);
  return { startMs, endMs: startMs + Math.round(CPU_RUSH_MS * scale), rate: CPU_RUSH_RATE };
}

/**
 * コンボ攻撃と加速攻撃で、CPU のタイムがどれだけ動いたか（2026-12-20）。
 * おぐこうが遊んで「攻撃されてるかが良く分からない」。結果の画面に、攻撃で稼いだ時間と加速で取られた時間を出すため。
 * 止まった時間をそのまま足すのではなく、CPU のタイムを「あり」と「なし」で2回計算して差を取る。
 * 結果の画面の CPU のタイムと同じ計算なので、ゴールした後の攻撃や、上限で切られた分は自然に数えない
 */
export interface BattleTimeEffect {
  /** コンボ攻撃で CPU のタイムが延びた時間（ミリ秒、0 以上） */
  readonly attackGainMs: number;
  /** 加速攻撃で CPU のタイムが縮んだ時間（ミリ秒、0 以上） */
  readonly rushLossMs: number;
}

/**
 * @param finishMs CPU のタイムを計算する関数（ふつうは cpuFinishMs に CPU の動き方とキー数を渡したもの）
 * @param stuns 試合で CPU が止まった区間（◆ とコンボ攻撃。matchStuns）
 * @param weakOnlyStuns ◆ で実際に止まった区間（appliedWeakStuns）。
 *   matchStuns に攻撃を渡さずに作ると、攻撃に上限を使われて効かなかった ◆ まで入り、稼いだ時間が少なく出る。
 *   結果の WEAK HIT の秒と同じ区間を使うので、WEAK HIT の秒と稼いだ時間を足すと、CPU が実際に遅れた時間になる
 * @param rushes CPU が加速した区間
 */
export function battleTimeEffect(
  finishMs: (stuns: readonly StunInterval[], rushes: readonly RushInterval[]) => number,
  stuns: readonly StunInterval[],
  weakOnlyStuns: readonly StunInterval[],
  rushes: readonly RushInterval[],
): BattleTimeEffect {
  const actual = finishMs(stuns, rushes);
  return {
    attackGainMs: Math.max(0, actual - finishMs(weakOnlyStuns, rushes)),
    rushLossMs: Math.max(0, finishMs(stuns, []) - actual),
  };
}

/** 結果の画面に出す、バトルのまとめ */
export interface BattleSummary {
  /** コンボ攻撃が出た回数 */
  readonly attacks: number;
  /** ガードの結果。加速攻撃の無い試合は "none" */
  readonly guard: GuardResult | "none";
  /** コンボ攻撃で稼いだ時間と、加速攻撃で取られた時間（battleTimeEffect） */
  readonly attackGainMs: number;
  readonly rushLossMs: number;
  /** ガードに失敗して、実際に CPU が加速したか（CPU がゴールした後の失敗では false） */
  readonly rushApplied: boolean;
  /** ガードに成功して、実際に加速を防いだか（CPU がゴールした後の成功では、防ぐ加速がもう無いので false） */
  readonly rushPrevented: boolean;
}

export function summarizeBattle(
  state: BattleState,
  effect: BattleTimeEffect,
  rushApplied: boolean,
  rushPrevented: boolean,
): BattleSummary {
  return {
    attacks: state.attacks,
    guard: state.guardWord === null ? "none" : state.guard,
    attackGainMs: effect.attackGainMs,
    rushLossMs: effect.rushLossMs,
    rushApplied,
    rushPrevented,
  };
}
