import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import type { BattleSummary } from "./battleRace";
import { getMessages } from "./messages";
import { buildBattleRows } from "./resultView";

// 結果の BATTLE の欄（BATTLE RACE、2026-11-23。稼いだ・取られた時間は 2026-12-20）
const m = getMessages();

function summary(overrides: Partial<BattleSummary> = {}): BattleSummary {
  return { attacks: 2, guard: "blocked", attackGainMs: 1000, rushLossMs: 0, rushApplied: false, ...overrides };
}

function valueOf(rows: ReturnType<typeof buildBattleRows>, id: string): string {
  return rows.find((row) => row.id === id)?.value ?? "";
}

function guardValue(guard: BattleSummary["guard"], rushApplied: boolean): string {
  return valueOf(buildBattleRows(summary({ guard, rushApplied }), m), "guard");
}

describe("buildBattleRows", () => {
  it("コンボ攻撃の回数、ガードの結果、攻撃で稼いだ時間、加速で取られた時間を並べる", () => {
    const rows = buildBattleRows(summary({ attackGainMs: 1049, rushLossMs: 900 }), m);
    expect(rows.map((row) => row.id)).toEqual(["comboAttacks", "guard", "attackGain", "rushLoss"]);
    expect(valueOf(rows, "comboAttacks")).toBe(m.times("2"));
    expect(valueOf(rows, "attackGain")).toBe(m.secondsGained("1.0"));
    expect(valueOf(rows, "rushLoss")).toBe(m.secondsLost("0.9"));
  });

  it("0 のときは符号を付けない（+0.0 秒 と出さない）", () => {
    const rows = buildBattleRows(summary({ attackGainMs: 0, rushLossMs: 40 }), m);
    expect(valueOf(rows, "attackGain")).toBe(m.seconds("0.0"));
    expect(valueOf(rows, "rushLoss")).toBe(m.seconds("0.0"));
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
    const rows = buildBattleRows(summary({ attacks: -1.5, guard: "none", attackGainMs: -300, rushLossMs: -1 }), m);
    expect(valueOf(rows, "comboAttacks")).toBe(m.times("0"));
    expect(valueOf(rows, "attackGain")).toBe(m.seconds("0.0"));
    expect(valueOf(rows, "rushLoss")).toBe(m.seconds("0.0"));
  });
});
