import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { getMessages } from "./messages";
import { buildBattleRows } from "./resultView";

// 結果の BATTLE の欄（BATTLE RACE、2026-11-23）
const m = getMessages();

function guardValue(guard: "pending" | "blocked" | "failed" | "none", rushApplied: boolean): string {
  const rows = buildBattleRows({ attacks: 2, guard, stunMs: 1000, rushApplied }, m);
  return rows.find((row) => row.id === "guard")?.value ?? "";
}

describe("buildBattleRows", () => {
  it("コンボ攻撃の回数、ガードの結果、CPU が止まった合計（0.1秒単位）を並べる", () => {
    const rows = buildBattleRows({ attacks: 2, guard: "blocked", stunMs: 1049, rushApplied: false }, m);
    expect(rows.map((row) => row.id)).toEqual(["comboAttacks", "guard", "cpuStopped"]);
    expect(rows[0]?.value).toBe(m.times("2"));
    expect(rows[2]?.value).toBe(m.seconds("1.0"));
  });

  it("ガードの結果: 成功・失敗・なし", () => {
    expect(guardValue("blocked", false)).toBe(m.resultGuardBlocked);
    expect(guardValue("failed", true)).toBe(m.resultGuardFailed);
    expect(guardValue("none", false)).toBe(m.resultGuardNone);
    // 決まらないまま終わることはふつう無いが、残っても「なし」と出す
    expect(guardValue("pending", false)).toBe(m.resultGuardNone);
  });

  it("CPU がゴールした後のミスで、加速しなかった失敗は「失敗（加速なし）」（盤面の表示とそろえる）", () => {
    expect(guardValue("failed", false)).toBe(m.resultGuardFailedNoRush);
  });

  it("回数と時間は、マイナスや小数でも崩れない", () => {
    const rows = buildBattleRows({ attacks: -1.5, guard: "none", stunMs: -300, rushApplied: false }, m);
    expect(rows[0]?.value).toBe(m.times("0"));
    expect(rows[2]?.value).toBe(m.seconds("0.0"));
  });
});
