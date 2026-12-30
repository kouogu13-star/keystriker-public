import { describe, expect, it } from "vitest";
import type { SessionRecord } from "../types/typing";
import { cpuWpmOf } from "./cpuSpeed";
import { FIRST_BATTLE, isNewcomer } from "./firstBattle";

// 件数だけを見るので、中身は空でよい
const oneRecord = [{} as SessionRecord];

describe("はじめてのバトル", () => {
  it("BATTLE RACE で、25 WPM の CPU と戦う", () => {
    expect(FIRST_BATTLE.mode).toBe("battle");
    expect(cpuWpmOf(FIRST_BATTLE.choice)).toBe(25);
  });

  it("記録を読み込み中は、初めてかどうかまだ分からない", () => {
    expect(isNewcomer(null, false)).toBeNull();
  });

  it("記録が0件なら初めて、1件でもあれば初めてではない", () => {
    expect(isNewcomer([], false)).toBe(true);
    expect(isNewcomer(oneRecord, false)).toBe(false);
  });

  it("一度始めた後は、記録が保存できていなくても初めての画面に戻さない", () => {
    expect(isNewcomer([], true)).toBe(false);
    expect(isNewcomer(null, true)).toBe(false);
  });
});
