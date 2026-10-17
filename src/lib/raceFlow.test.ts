import { describe, expect, it } from "vitest";
import { fromEventTime, type PerfMs } from "./raceClock";
import {
  advanceRace,
  canType,
  countdownDisplay,
  finishRace,
  onPageHidden,
  onPageVisible,
  raceElapsedMs,
  startCountdown,
  type RaceState,
} from "./raceFlow";

/** テスト用の時刻（ミリ秒） */
const t = (ms: number): PerfMs => fromEventTime(ms);

/** 1000ミリ秒にカウントダウンを始めて、4000ミリ秒に 0 になった競走 */
const racing: RaceState = { phase: "racing", zeroAt: t(4000) };

describe("カウントダウン", () => {
  it("始めた直後は 3、1秒後に 2、2秒後に 1 を出す", () => {
    const state = startCountdown(t(1000));
    expect(countdownDisplay(state, t(1000))).toBe(3);
    expect(countdownDisplay(state, t(1999))).toBe(3);
    expect(countdownDisplay(state, t(2000))).toBe(2);
    expect(countdownDisplay(state, t(3000))).toBe(1);
  });

  it("3秒たつまでは、カウントダウン中のまま", () => {
    const state = startCountdown(t(1000));
    expect(advanceRace(state, t(3999))).toBe(state);
  });

  it("3秒たったら競走中になり、0 の時刻は「始めた時刻 + 3秒」", () => {
    const state = advanceRace(startCountdown(t(1000)), t(4000));
    expect(state).toEqual({ phase: "racing", zeroAt: 4000 });
  });

  it("画面の更新が遅れて呼ばれても、0 の時刻はずれない", () => {
    const state = advanceRace(startCountdown(t(1000)), t(4250));
    expect(state).toEqual({ phase: "racing", zeroAt: 4000 });
  });

  it("0 になってから 0.5秒は「スタート！」を出し、その後は何も出さない", () => {
    expect(countdownDisplay(racing, t(4000))).toBe("go");
    expect(countdownDisplay(racing, t(4499))).toBe("go");
    expect(countdownDisplay(racing, t(4500))).toBeNull();
  });
});

describe("打てるかどうか", () => {
  it("カウントダウン中は打てない（キーを判定にもミスにも数えない）", () => {
    expect(canType(startCountdown(t(0)))).toBe(false);
    expect(canType({ phase: "waiting" })).toBe(false);
  });

  it("競走中だけ打てる", () => {
    expect(canType(racing)).toBe(true);
  });

  it("打ち切った後は打てない", () => {
    expect(canType(finishRace(racing, t(8240)))).toBe(false);
  });
});

describe("タブを裏に回したとき", () => {
  it("カウントダウン中なら止めて、表に戻ったら 3 からやり直す", () => {
    const hidden = onPageHidden(startCountdown(t(1000)));
    expect(hidden).toEqual({ phase: "waiting" });
    // 止めている間は、時間がたっても競走は始まらない
    expect(advanceRace(hidden, t(9000))).toBe(hidden);
    const restarted = onPageVisible(hidden, t(9000));
    expect(restarted).toEqual({ phase: "countdown", startedAt: 9000 });
    expect(countdownDisplay(restarted, t(9000))).toBe(3);
  });

  it("競走中は止めない", () => {
    expect(onPageHidden(racing)).toBe(racing);
    expect(onPageVisible(racing, t(9000))).toBe(racing);
  });
});

describe("打ち切り", () => {
  it("タイムは、0 から打ち切ったキーまで", () => {
    const finished = finishRace(racing, t(8240));
    expect(raceElapsedMs(finished)).toBe(4240);
  });

  it("打ち切る前のタイムは null", () => {
    expect(raceElapsedMs(racing)).toBeNull();
    expect(raceElapsedMs(startCountdown(t(0)))).toBeNull();
  });

  it("カウントダウン中に打ち切りが来ても、何も変えない", () => {
    const state = startCountdown(t(0));
    expect(finishRace(state, t(500))).toBe(state);
  });
});
