import { describe, expect, it } from "vitest";
import { basicStrokeKeysByKana, basicStrokeProgress } from "./basicStrokes";
import { EmptyReadingError, UnsupportedCharacterError } from "./errors";

describe("basicStrokeProgress", () => {
  it("普通のかなは、ローマ字の基本の打ち方の長さ（ぷろぐらみんぐ → 13キー）", () => {
    // pu・ro・gu・ra・mi・n・gu。途中の「ん」は、次が子音なので n 1回
    const progress = basicStrokeProgress("ぷろぐらみんぐ");
    expect(progress).toHaveLength(13);
    expect(progress).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6, 7]);
  });

  it("文の最後の「ん」は nn の2キー（あん → 3キー）", () => {
    // a・n・n。最後の「ん」は nn が揃うまで打ち切らないので、2打目では 1 のまま
    expect(basicStrokeProgress("あん")).toEqual([1, 1, 2]);
  });

  it("途中の「ん」は n 1回、最後の「ん」は nn（ぺんぎん → 7キー）", () => {
    // pe・n・gi・nn
    expect(basicStrokeProgress("ぺんぎん")).toEqual([0, 1, 2, 2, 3, 3, 4]);
  });

  it("「っ」は次の子音を重ねる1キー（きって → 5キー）", () => {
    // ki・t・te。重ねた t で「っ」を打ち切る
    expect(basicStrokeProgress("きって")).toEqual([0, 1, 2, 2, 3]);
  });

  it("拗音は2かなを1度に打ち切る（きゃ → 3キー）", () => {
    // kya。3打目で、2かなとも打ち切る
    expect(basicStrokeProgress("きゃ")).toEqual([0, 0, 2]);
  });

  it("最後の値は、お題のかなの数", () => {
    const progress = basicStrokeProgress("えんとりーしーと");
    expect(progress[progress.length - 1]).toBe(8);
  });

  it("読みが空なら EmptyReadingError", () => {
    expect(() => basicStrokeProgress("")).toThrow(EmptyReadingError);
  });

  it("対応していない文字なら UnsupportedCharacterError", () => {
    expect(() => basicStrokeProgress("カナ")).toThrow(UnsupportedCharacterError);
  });
});

describe("basicStrokeKeysByKana", () => {
  it("かな1文字ごとに、基本の打ち方で押すキーを集める", () => {
    expect(basicStrokeKeysByKana("かな")).toEqual([["k", "a"], ["n", "a"]]);
  });

  it("最後の「ん」は nn の2キーとも「ん」のキー", () => {
    expect(basicStrokeKeysByKana("あん")).toEqual([["a"], ["n", "n"]]);
  });

  it("拗音は、前のかなに3キーとも入り、小さいかなにはキーが無い（1度に打ち切るため）", () => {
    expect(basicStrokeKeysByKana("きゃ")).toEqual([["k", "y", "a"], []]);
  });

  it("全部のキーを並べると、基本の打ち方のキー数と同じ", () => {
    const keys = basicStrokeKeysByKana("ぷろぐらみんぐ").flat();
    expect(keys).toHaveLength(basicStrokeProgress("ぷろぐらみんぐ").length);
  });
});
