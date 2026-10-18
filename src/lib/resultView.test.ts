import { describe, expect, it } from "vitest";
import { getMessages } from "./messages";
import { fromEventTime } from "./raceClock";
import { raceResult } from "./raceResult";
import { buildRaceSummary, buildResultRows } from "./resultView";
import type { SessionStats } from "./stats";

const m = getMessages("ja");

/** 行を「項目名: 値」の文字にして、テストを読みやすくする */
function rowsText(stats: SessionStats): string[] {
  return buildResultRows(stats, m).map((row) => `${row.label}: ${row.value}`);
}

describe("buildResultRows", () => {
  it("タイム・WPM・正確率・ミス数を、小数1桁と単位つきで並べる", () => {
    const stats: SessionStats = {
      elapsedMs: 12_345,
      totalKeys: 40,
      correctKeys: 38,
      missKeys: 2,
      accuracy: 0.95,
      wpm: 36.937,
    };
    expect(rowsText(stats)).toEqual(["タイム: 12.3 秒", "WPM: 36.9", "正確率: 95.0%", "ミス数: 2 回"]);
  });

  it("0秒のときは、WPM を「—」にする（単位も付けない）", () => {
    const stats: SessionStats = {
      elapsedMs: 0,
      totalKeys: 1,
      correctKeys: 1,
      missKeys: 0,
      accuracy: 1,
      wpm: null,
    };
    expect(rowsText(stats)).toEqual(["タイム: 0.0 秒", "WPM: —", "正確率: 100.0%", "ミス数: 0 回"]);
  });

  it("正確率が出せないときは「—」で、「—%」にはしない", () => {
    const stats: SessionStats = {
      elapsedMs: 0,
      totalKeys: 0,
      correctKeys: 0,
      missKeys: 0,
      accuracy: null,
      wpm: null,
    };
    const accuracyRow = buildResultRows(stats, m).find((row) => row.id === "accuracy");
    expect(accuracyRow?.value).toBe("—");
  });
});

describe("buildRaceSummary", () => {
  /** 自分のタイムが playerMs、CPU のタイムが cpuMs の勝負の欄を作る */
  function summary(playerMs: number, cpuMs: number) {
    return buildRaceSummary(raceResult(fromEventTime(0), fromEventTime(playerMs), cpuMs), m);
  }

  it("2つのタイムと差は、画面の数字どうしで合う（4.24秒 / 3.46秒 → 4.2 / 3.5 / 0.7）", () => {
    const result = summary(4240, 3460);
    expect(result.rows.map((row) => `${row.label}: ${row.value}`)).toEqual([
      "あなた: 4.2 秒",
      "CPU: 3.5 秒",
      "差: 0.7 秒",
    ]);
    expect(result.message).toBe("惜しい！ あと 0.7 秒。もう一度で追いつこう");
  });

  it("差が2秒以上の負けは、打ち切れたことを前向きに伝える（5.3秒 / 3.3秒）", () => {
    expect(summary(5300, 3300).message).toBe("最後まで打ち切れたね！ CPU との差は 2.0 秒。少しずつ縮めていこう");
  });

  it("勝ち・同着の文", () => {
    expect(summary(3000, 3470).message).toBe("勝ち！ CPU より 0.5 秒速かった");
    expect(summary(4240, 4190).message).toBe("同着！ いい勝負");
  });

  it("結果の欄のタイムも、勝負の欄と同じ丸め方で出る", () => {
    const stats: SessionStats = {
      elapsedMs: 3450,
      totalKeys: 10,
      correctKeys: 10,
      missKeys: 0,
      accuracy: 1,
      wpm: 34.8,
    };
    const timeRow = buildResultRows(stats, m).find((row) => row.id === "time");
    const playerRow = summary(3450, 1000).rows.find((row) => row.id === "player");
    expect(timeRow?.value).toBe("3.5 秒");
    expect(playerRow?.value).toBe("3.5 秒");
  });
});
