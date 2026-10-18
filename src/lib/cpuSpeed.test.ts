import { describe, expect, it } from "vitest";
import { CPU_SPEEDS, cpuWpmOf, DEFAULT_CPU_SPEED } from "./cpuSpeed";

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
});
