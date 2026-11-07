import { describe, expect, it } from "vitest";
import { CPU_REACTION_MS, CPU_SPEEDS, cpuPaceOf, cpuWpmOf, DEFAULT_CPU_SPEED, WEAK_POINT_STUN_MS, WEAK_POINT_STUN_TOTAL_CAP_MS } from "./cpuSpeed";

describe("CPU の速さ", () => {
  it("3段階を、遅い順に並べる（仮の値: 25 / 45 / 70 WPM）", () => {
    expect(CPU_SPEEDS.map((speed) => speed.id)).toEqual(["slow", "normal", "fast"]);
    expect(CPU_SPEEDS.map((speed) => speed.wpm)).toEqual([25, 45, 70]);
  });

  it("最初は「ふつう」", () => {
    expect(DEFAULT_CPU_SPEED).toBe("normal");
    expect(cpuWpmOf(DEFAULT_CPU_SPEED)).toBe(45);
  });

  it("種類から WPM を引ける", () => {
    expect(cpuWpmOf("slow")).toBe(25);
    expect(cpuWpmOf("fast")).toBe(70);
  });

  it("固定の速さの動き方は、どれも反応 0.4秒（仮の値）で1キー目、その後はその速さ", () => {
    expect(cpuPaceOf("slow")).toEqual({ wpm: 25, reactionMs: 400 });
    expect(cpuPaceOf("normal")).toEqual({ wpm: 45, reactionMs: 400 });
    expect(cpuPaceOf("fast")).toEqual({ wpm: 70, reactionMs: CPU_REACTION_MS });
  });

  it("弱点を打ったときに CPU が止まる時間は 0.2秒（仮の値）", () => {
    expect(WEAK_POINT_STUN_MS).toBe(200);
    // 合計の上限は 1回の時間より長い（少なくとも1回はひるめる）
    expect(WEAK_POINT_STUN_TOTAL_CAP_MS).toBe(1000);
    expect(WEAK_POINT_STUN_TOTAL_CAP_MS).toBeGreaterThanOrEqual(WEAK_POINT_STUN_MS);
  });
});
