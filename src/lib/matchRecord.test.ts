import { describe, expect, it } from "vitest";
import type { SessionRecord, SessionResult } from "@/types/typing";
import { rankOf, winLossOf } from "./matchRecord";
import { parseSessionRecord } from "./sessionRecord";

/** 打つ速さが wpm の記録（60秒で wpm × 5 キー） */
function play(wpm: number, result?: SessionResult): SessionRecord {
  return {
    version: 2,
    id: `id-${wpm}`,
    language: "ja",
    topicId: "it-01",
    cpu: { kind: "growing", wpm: 45, reactionMs: 400 },
    playedAt: 1_760_000_000_000,
    durationMs: 60_500,
    reactionMs: 500,
    firstKeyCorrect: false,
    correctKeys: wpm * 5,
    misses: [],
    expectedCounts: {},
    ...(result === undefined ? {} : { result }),
  };
}

describe("winLossOf", () => {
  it("勝敗を数える。勝敗を残していない古い記録は数えない", () => {
    const records = [
      play(40),
      play(40, { outcome: "win", gapTenths: 3 }),
      play(40, { outcome: "win", gapTenths: 9 }),
      play(40, { outcome: "lose", gapTenths: 12 }),
      play(40, { outcome: "draw", gapTenths: 0 }),
    ];
    expect(winLossOf(records)).toEqual({ wins: 2, losses: 1, draws: 1 });
  });

  it("勝敗の分かる記録が無ければ null", () => {
    expect(winLossOf([play(40)])).toBeNull();
  });
});

describe("rankOf", () => {
  it("3試合に足りなければ、まだ決めない", () => {
    expect(rankOf([play(40), play(40)])).toBeNull();
  });

  it("10 WPM 刻みに切り下げる", () => {
    expect(rankOf([play(43), play(47), play(49)])).toBe(40);
  });

  it("10 WPM に届くまでは出さない", () => {
    expect(rankOf([play(8), play(8), play(8)])).toBeNull();
  });

  it("1回のまぐれでは上がらない", () => {
    expect(rankOf([play(43), play(44), play(90), play(45)])).toBe(40);
  });

  it("一度届いたら、その後に遅くなっても下がらない", () => {
    expect(rankOf([play(52), play(53), play(54), ...Array.from({ length: 10 }, () => play(31))])).toBe(50);
  });
});

describe("勝敗の保存", () => {
  it("読み書きで勝敗が残る", () => {
    const record = play(40, { outcome: "lose", gapTenths: 12 });
    expect(parseSessionRecord(JSON.parse(JSON.stringify(record)))).toEqual(record);
  });

  it("勝敗が無い・壊れていても、記録そのものは捨てない", () => {
    expect(parseSessionRecord(play(40))).toEqual(play(40));
    expect(parseSessionRecord({ ...play(40), result: { outcome: "maybe", gapTenths: 1 } })).toEqual(play(40));
  });
});
