// 1回の競走の流れ（カウントダウン → 競走中 → 打ち切り）を決める。
// gameFlow.ts と同じく、「いまの状態」と「時刻」を受け取って「次の状態」を返す純粋な関数にする。
// 時刻は外から渡すので、テストでは好きな時刻を入れて、流れを確かめられる。
//
// 決まり（おぐこう確定 2026-10-17）
// - 3・2・1 のカウントダウンの 0 で、CPU とタイム計測を同時に始める
// - カウントダウン中のキーは、判定にもミスにも数えない（打てるのは競走中だけ）
// - カウントダウン中にタブを裏に回したら、戻ったときにやり直す。競走中は止めない

import { addMs, elapsedMsBetween, type PerfMs } from "./raceClock";

/** カウントダウンの長さ（3・2・1 を1秒ずつ） */
export const COUNTDOWN_MS = 3000;
/** 0 になった後、「スタート！」を出しておく長さ */
export const GO_SHOW_MS = 500;

export type RaceState =
  /** タブが裏に回っていて、カウントダウンを止めている。表に戻ったらやり直す */
  | { readonly phase: "waiting" }
  /** カウントダウン中。startedAt はカウントダウンを始めた時刻 */
  | { readonly phase: "countdown"; readonly startedAt: PerfMs }
  /** 競走中。zeroAt はカウントダウンが 0 になった時刻（タイムと CPU の起点） */
  | { readonly phase: "racing"; readonly zeroAt: PerfMs }
  /** 打ち切った。finishAt は打ち切ったキーを押した時刻 */
  | { readonly phase: "finished"; readonly zeroAt: PerfMs; readonly finishAt: PerfMs };

/** カウントダウンを始める */
export function startCountdown(now: PerfMs): RaceState {
  return { phase: "countdown", startedAt: now };
}

/**
 * 時刻を進める。カウントダウンが終わっていたら、競走中にする。
 * 0 の時刻は「呼ばれた時刻」ではなく「始めた時刻 + 3秒」にする。
 * 画面の更新が少し遅れて呼ばれても、タイムの起点がずれないようにするため
 */
export function advanceRace(state: RaceState, now: PerfMs): RaceState {
  if (state.phase !== "countdown") {
    return state;
  }
  const zeroAt = addMs(state.startedAt, COUNTDOWN_MS);
  return now >= zeroAt ? { phase: "racing", zeroAt } : state;
}

/** タブが裏に回ったとき。カウントダウン中なら止める。競走中と打ち切り後は、そのまま */
export function onPageHidden(state: RaceState): RaceState {
  return state.phase === "countdown" ? { phase: "waiting" } : state;
}

/** タブが表に戻ったとき。止めていたなら、カウントダウンをはじめからやり直す */
export function onPageVisible(state: RaceState, now: PerfMs): RaceState {
  return state.phase === "waiting" ? startCountdown(now) : state;
}

/** お題を打ち切ったとき。競走中でなければ、何も変えない */
export function finishRace(state: RaceState, finishAt: PerfMs): RaceState {
  if (state.phase !== "racing") {
    return state;
  }
  return { phase: "finished", zeroAt: state.zeroAt, finishAt };
}

/**
 * キーを押した時刻で、競走の状態を進める。
 * カウントダウンの表示はタイマーで切り替えているので、PC が重くてタイマーが遅れると、
 * 0 を過ぎてから押したキーなのに、まだカウントダウン中の扱いになって無視されてしまう。
 * キーの時刻（event.timeStamp）で先に進めておけば、0 を過ぎて押したキーは必ず競走中として扱える。
 * 0 より前に押したキーは、今までどおりカウントダウン中のまま（無視する）
 */
export function raceStateAtKey(state: RaceState, keyAt: PerfMs): RaceState {
  return advanceRace(state, keyAt);
}

/** キーを判定に回してよいか。競走中だけ */
export function canType(state: RaceState): boolean {
  return state.phase === "racing";
}

/** 画面に出すカウントダウンの表示。3・2・1 の数、"go"（「スタート！」）、null（何も出さない） */
export type CountdownDisplay = 3 | 2 | 1 | "go" | null;

/**
 * いまのカウントダウンの表示。0 になってから GO_SHOW_MS の間は "go"。
 * "go" は 0 の時刻だけで決める。その間に打ち切っても、同じ長さで消える
 */
export function countdownDisplay(state: RaceState, now: PerfMs): CountdownDisplay {
  if (state.phase === "countdown") {
    const remainingMs = COUNTDOWN_MS - elapsedMsBetween(state.startedAt, now);
    if (remainingMs > 2000) {
      return 3;
    }
    if (remainingMs > 1000) {
      return 2;
    }
    // 残りが 0 以下でも、advanceRace が呼ばれるまでは 1 のまま見せる
    return 1;
  }
  if (
    (state.phase === "racing" || state.phase === "finished") &&
    elapsedMsBetween(state.zeroAt, now) < GO_SHOW_MS
  ) {
    return "go";
  }
  return null;
}

/**
 * カウントダウンの表示が、次に変わるまでのミリ秒。もう変わらないなら null。
 * 画面は、この時間だけ待ってから表示を更新する。
 * 画面の描き直しの合図（requestAnimationFrame）に任せると、ブラウザの状態によっては1秒に1回まで間引かれ、
 * 「スタート！」の長さが回によって 0〜1秒ぶれた（見つけたバグ。raceFlow.test.ts に残した）。
 * 変わる時刻を計算して待てば、毎回同じ長さになる
 */
export function nextDisplayChangeMs(state: RaceState, now: PerfMs): number | null {
  if (state.phase === "countdown") {
    const remainingMs = COUNTDOWN_MS - elapsedMsBetween(state.startedAt, now);
    // 3 → 2 は残り2秒、2 → 1 は残り1秒、1 → 「スタート！」は残り0秒で変わる
    if (remainingMs > 2000) {
      return remainingMs - 2000;
    }
    if (remainingMs > 1000) {
      return remainingMs - 1000;
    }
    return Math.max(0, remainingMs);
  }
  if (state.phase === "racing" || state.phase === "finished") {
    const sinceZero = elapsedMsBetween(state.zeroAt, now);
    return sinceZero < GO_SHOW_MS ? GO_SHOW_MS - sinceZero : null;
  }
  // 止めている間（waiting）は変わらない。表に戻ってカウントダウンをやり直すときに、また数え始める
  return null;
}

/** 打ち切ったときのタイム（0 から打ち切りまでのミリ秒）。打ち切る前は null */
export function raceElapsedMs(state: RaceState): number | null {
  return state.phase === "finished" ? elapsedMsBetween(state.zeroAt, state.finishAt) : null;
}
