import { describe, expect, it } from "vitest";
import { splitReading } from "./readingView";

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
