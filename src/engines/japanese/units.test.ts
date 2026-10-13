import { describe, expect, it } from "vitest";
import { EmptyReadingError, UnsupportedCharacterError } from "./errors";
import { buildUnits } from "./units";

/** 単位の「かな」だけを並べる */
function kanaOf(reading: string): string[] {
  return buildUnits(reading).map((unit) => unit.kana);
}

describe("単位への分け方", () => {
  it("普通のかなは1文字ずつ", () => {
    expect(kanaOf("ねこ")).toEqual(["ね", "こ"]);
  });

  it("拗音は2文字で1単位", () => {
    expect(kanaOf("きゃく")).toEqual(["きゃ", "く"]);
    expect(kanaOf("ぎゅうにゅう")).toEqual(["ぎゅ", "う", "にゅ", "う"]);
  });

  it("拗音の組になっていない小書き文字は、単独の単位", () => {
    expect(kanaOf("あゃ")).toEqual(["あ", "ゃ"]);
  });

  it("「ん」と「っ」は、それぞれ専用の単位", () => {
    const units = buildUnits("かんっ");
    expect(units.map((u) => u.kind)).toEqual(["normal", "n", "sokuon"]);
  });

  it("kanaLength は、かなの数（拗音は2）", () => {
    expect(buildUnits("きゃく").map((u) => u.kanaLength)).toEqual([2, 1]);
  });

  it("長音と句読点も単位になる", () => {
    expect(kanaOf("らーめん、。")).toEqual(["ら", "ー", "め", "ん", "、", "。"]);
  });
});

describe("「ん」の打ち方", () => {
  function nCandidates(reading: string): readonly string[] {
    const unit = buildUnits(reading).find((u) => u.kind === "n");
    return unit?.candidates ?? [];
  }

  it("次が子音で始まるかななら、n 1回でも打てる（n が基本の打ち方）", () => {
    expect(nCandidates("かんこ")).toEqual(["n", "nn", "xn"]);
    expect(nCandidates("しんぶん")).toEqual(["n", "nn", "xn"]);
    expect(nCandidates("かんきゃ")).toEqual(["n", "nn", "xn"]);
    expect(nCandidates("ほんを")).toEqual(["n", "nn", "xn"]);
  });

  it("末尾なら、nn が必要", () => {
    expect(nCandidates("あん")).toEqual(["nn", "xn"]);
  });

  it("次が母音なら、nn が必要（na と区別がつかないため）", () => {
    expect(nCandidates("んあ")).toEqual(["nn", "xn"]);
  });

  it("次がな行なら、nn が必要", () => {
    expect(nCandidates("んな")).toEqual(["nn", "xn"]);
  });

  it("次がや行なら、nn が必要（ny は「にゃ」になるため）", () => {
    expect(nCandidates("んや")).toEqual(["nn", "xn"]);
  });

  it("次が「っ」や、長音・句読点なら、nn が必要", () => {
    expect(nCandidates("んっか")).toEqual(["nn", "xn"]);
    expect(nCandidates("んー")).toEqual(["nn", "xn"]);
    expect(nCandidates("ん、")).toEqual(["nn", "xn"]);
  });

  it("次が「ん」のとき、1つ目は nn が必要", () => {
    const units = buildUnits("んん");
    expect(units[0]?.candidates).toEqual(["nn", "xn"]);
  });
});

describe("エラー", () => {
  it("空の読みは EmptyReadingError", () => {
    expect(() => buildUnits("")).toThrow(EmptyReadingError);
  });

  it("対応していない文字は、何文字目かを教える", () => {
    expect(() => buildUnits("かゐ")).toThrow(UnsupportedCharacterError);
    expect(() => buildUnits("かゐ")).toThrow(/「ゐ」（2 文字目）/);
  });

  it("漢字・英字・カタカナ・空白は読みとして受け付けない", () => {
    for (const reading of ["猫", "cat", "ネコ", "ね こ", "ねこ!"]) {
      expect(() => buildUnits(reading), reading).toThrow(UnsupportedCharacterError);
    }
  });

  it("拗音の途中で未対応の文字が来ても、その位置を教える", () => {
    try {
      buildUnits("きゃゐ");
      expect.unreachable("例外が投げられるはず");
    } catch (error) {
      expect(error).toBeInstanceOf(UnsupportedCharacterError);
      expect((error as UnsupportedCharacterError).index).toBe(2);
    }
  });
});
