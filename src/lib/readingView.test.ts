import { describe, expect, it } from "vitest";
import { addMissedIndex, buildReadingCells, cpuMarker, splitReading } from "./readingView";

describe("splitReading", () => {
  it("0 のときは、全部が「まだ」になる", () => {
    expect(splitReading("さくら", 0)).toEqual({ done: "", rest: "さくら" });
  });

  it("途中までを「打てた」と「まだ」に分ける", () => {
    expect(splitReading("さくら", 2)).toEqual({ done: "さく", rest: "ら" });
  });

  it("全部打てたら、まだは空になる", () => {
    expect(splitReading("さくら", 3)).toEqual({ done: "さくら", rest: "" });
  });

  it("範囲外の値でも壊れない（負の数、文字数より大きい数）", () => {
    expect(splitReading("さくら", -1)).toEqual({ done: "", rest: "さくら" });
    expect(splitReading("さくら", 99)).toEqual({ done: "さくら", rest: "" });
  });

  it("小数が来ても切り捨てて扱う", () => {
    expect(splitReading("さくら", 1.9)).toEqual({ done: "さ", rest: "くら" });
  });
});

/** 状態だけを並べて見る（テストを読みやすくするため） */
function states(reading: string, completed: number, missed: ReadonlySet<number> = new Set()): string[] {
  return buildReadingCells(reading, completed, missed).map((cell) => cell.state);
}

describe("buildReadingCells", () => {
  it("0 のときは、先頭が「いま打つ」、残りは「まだ」", () => {
    expect(states("さくら", 0)).toEqual(["current", "rest", "rest"]);
  });

  it("途中までは「打てた」、次の1文字が「いま打つ」", () => {
    expect(states("さくら", 2)).toEqual(["done", "done", "current"]);
  });

  it("全部打ち切ったら、「いま打つ」は無くなる", () => {
    expect(states("さくら", 3)).toEqual(["done", "done", "done"]);
  });

  it("範囲外の値や小数でも壊れない", () => {
    expect(states("さくら", -1)).toEqual(["current", "rest", "rest"]);
    expect(states("さくら", 99)).toEqual(["done", "done", "done"]);
    expect(states("さくら", 1.9)).toEqual(["done", "current", "rest"]);
  });

  it("文字はそのまま1文字ずつ並ぶ", () => {
    expect(buildReadingCells("きゃっ", 0, new Set()).map((cell) => cell.char)).toEqual(["き", "ゃ", "っ"]);
  });

  it("ミスした位置だけ missed が true になる（打てた後も跡が残る）", () => {
    const cells = buildReadingCells("さくら", 2, new Set([0, 2]));
    expect(cells.map((cell) => cell.missed)).toEqual([true, false, true]);
    expect(cells[0]?.state).toBe("done");
    expect(cells[2]?.state).toBe("current");
  });

  it("空の読みなら、空の配列を返す", () => {
    expect(buildReadingCells("", 0, new Set())).toEqual([]);
  });
});

describe("addMissedIndex", () => {
  it("新しい位置を足した、別の集合を返す（元は変えない）", () => {
    const before: ReadonlySet<number> = new Set([1]);
    const after = addMissedIndex(before, 3);
    expect([...after].sort()).toEqual([1, 3]);
    expect([...before]).toEqual([1]);
    expect(after).not.toBe(before);
  });

  it("もうある位置なら、同じ集合をそのまま返す（無駄な再描画を避ける）", () => {
    const before: ReadonlySet<number> = new Set([1]);
    expect(addMissedIndex(before, 1)).toBe(before);
  });
});

describe("cpuMarker", () => {
  it("CPU が打っているかなに ▼ を置く（0かななら最初のかな）", () => {
    expect(cpuMarker(0, 7)).toEqual({ index: 0, finished: false });
    expect(cpuMarker(3, 7)).toEqual({ index: 3, finished: false });
  });

  it("打ち切ったら、最後のかなに置いて「CPU ゴール」にする", () => {
    expect(cpuMarker(7, 7)).toEqual({ index: 6, finished: true });
  });

  it("範囲外の値が来ても壊れない", () => {
    expect(cpuMarker(-1, 7)).toEqual({ index: 0, finished: false });
    expect(cpuMarker(99, 7)).toEqual({ index: 6, finished: true });
  });
});
