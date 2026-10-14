import { describe, expect, it } from "vitest";
import { getMessages } from "./messages";
import { buildResultRows } from "./resultView";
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
