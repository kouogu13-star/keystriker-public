import { describe, expect, it } from "vitest";
import { fromEventTime, type PerfMs } from "./raceClock";
import {
  advanceRace,
  canType,
  countdownDisplay,
  finishRace,
  nextDisplayChangeMs,
  onPageHidden,
  onPageVisible,
  raceElapsedMs,
  raceStateAtKey,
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

/**
 * 画面と同じやり方（表示が次に変わる時刻まで待って、更新する）で時間を進め、表示が変わった時刻を記録する。
 * finishAt を渡すと、その時刻に打ち切ったことにする
 */
function simulateDisplay(startAt: number, finishAt: number | null = null): [number, string][] {
  let state = startCountdown(t(startAt));
  let now = startAt;
  const changes: [number, string][] = [[now, String(countdownDisplay(state, t(now)))]];
  for (let step = 0; step < 20; step += 1) {
    const wait = nextDisplayChangeMs(state, t(now));
    if (wait === null) {
      break;
    }
    const nextNow = now + wait;
    // 打ち切りの時刻が、次の更新より前に来たら、先に打ち切りを処理する
    if (finishAt !== null && state.phase === "racing" && finishAt < nextNow) {
      state = finishRace(state, t(finishAt));
    }
    now = nextNow;
    state = advanceRace(state, t(now));
    const shown = String(countdownDisplay(state, t(now)));
    if (shown !== changes[changes.length - 1]?.[1]) {
      changes.push([now, shown]);
    }
  }
  return changes;
}

describe("表示が変わるまでの時間（nextDisplayChangeMs）", () => {
  it("3 → 2 → 1 → スタート！ → 消える、の順に、決まった時刻で変わる", () => {
    expect(simulateDisplay(1000)).toEqual([
      [1000, "3"],
      [2000, "2"],
      [3000, "1"],
      [4000, "go"],
      [4500, "null"],
    ]);
  });

  it("「スタート！」は、何回やっても毎回ちょうど 0.5秒で消える（回によって長さがぶれたバグ）", () => {
    for (const startAt of [0, 1234, 98_765]) {
      const changes = simulateDisplay(startAt);
      const goAt = changes.find(([, shown]) => shown === "go")?.[0];
      const goneAt = changes.find(([, shown]) => shown === "null")?.[0];
      expect(goAt).toBe(startAt + 3000);
      expect(goneAt).toBe(startAt + 3500);
    }
  });

  it("「スタート！」の間に打ち切っても、0.5秒で消える（出たまま残らない）", () => {
    const changes = simulateDisplay(1000, 4200);
    expect(changes[changes.length - 1]).toEqual([4500, "null"]);
  });

  it("途中の時刻からでも、次に変わるまでの残りを返す", () => {
    const state = startCountdown(t(1000));
    expect(nextDisplayChangeMs(state, t(1250))).toBe(750);
    expect(nextDisplayChangeMs(racing, t(4100))).toBe(400);
  });

  it("「スタート！」が消えた後と、止めている間は null（もう待たない）", () => {
    expect(nextDisplayChangeMs(racing, t(4500))).toBeNull();
    expect(nextDisplayChangeMs({ phase: "waiting" }, t(0))).toBeNull();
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

  it("タイマーが遅れてカウントダウン中のままでも、0 を過ぎて押したキーは打てる（見直しで見つけたバグ）", () => {
    // 1000ミリ秒に始めたので 0 は 4000ミリ秒。表示のタイマーがまだ動いておらず、状態はカウントダウンのまま
    const stale = startCountdown(t(1000));
    expect(canType(stale)).toBe(false);
    const atKey = raceStateAtKey(stale, t(4005));
    expect(atKey).toEqual({ phase: "racing", zeroAt: t(4000) });
    expect(canType(atKey)).toBe(true);
  });

  it("0 ちょうどに押したキーは打てる、0 より前は打てない", () => {
    expect(canType(raceStateAtKey(startCountdown(t(1000)), t(4000)))).toBe(true);
    expect(canType(raceStateAtKey(startCountdown(t(1000)), t(3999)))).toBe(false);
  });

  it("裏に回して止めている間（waiting）は、キーの時刻で進めても打てない", () => {
    expect(canType(raceStateAtKey({ phase: "waiting" }, t(99_999)))).toBe(false);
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
