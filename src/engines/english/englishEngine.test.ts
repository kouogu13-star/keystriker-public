import { describe, expect, it } from "vitest";
import { EmptyReadingError, EngineNotStartedError, UnsupportedCharacterError } from "../japanese/errors";
import { EnglishEngine } from "./englishEngine";

function started(reading: string): EnglishEngine {
  const engine = new EnglishEngine();
  engine.start(reading, reading);
  return engine;
}

describe("EnglishEngine", () => {
  it("1文字ずつ合っていれば進み、最後の文字で打ち切る", () => {
    const engine = started("ok");
    expect(engine.handleKey("o")).toEqual({ isCorrect: true, isFinished: false });
    expect(engine.handleKey("k")).toEqual({ isCorrect: true, isFinished: true });
    expect(engine.isFinished()).toBe(true);
    expect(engine.peekExpectedKey()).toBeNull();
  });

  it("違うキーはミスで、進まない", () => {
    const engine = started("ok");
    expect(engine.handleKey("p")).toEqual({ isCorrect: false, isFinished: false });
    expect(engine.getProgress().completedKana).toBe(0);
    expect(engine.peekExpectedKey()).toBe("o");
  });

  it("大文字と小文字を見分ける（Shift の押し忘れはミス）", () => {
    const engine = started("Go");
    expect(engine.peekExpectedKey()).toBe("G");
    expect(engine.handleKey("g").isCorrect).toBe(false);
    expect(engine.handleKey("G").isCorrect).toBe(true);
  });

  it("空白と記号も1文字として打つ", () => {
    const engine = started("a-b c");
    for (const key of ["a", "-", "b", " ", "c"]) {
      expect(engine.handleKey(key).isCorrect).toBe(true);
    }
    expect(engine.isFinished()).toBe(true);
  });

  it("進み具合は、打ち終えた文字の数と全体の数。打ちかけはいつも空", () => {
    const engine = started("abc");
    engine.handleKey("a");
    expect(engine.getProgress()).toEqual({ completedKana: 1, totalKana: 3, typedInCurrentKana: "" });
  });

  it("打ち切った後のキーは、ミスにして打ち切ったまま", () => {
    const engine = started("a");
    engine.handleKey("a");
    expect(engine.handleKey("a")).toEqual({ isCorrect: false, isFinished: true });
  });

  it("2文字以上の名前のキー（Shift など）はミスにする（盤面が先に外すので、ふつうは届かない）", () => {
    expect(started("a").handleKey("Shift").isCorrect).toBe(false);
  });

  it("start の前に handleKey を呼ぶとエラー", () => {
    expect(() => new EnglishEngine().handleKey("a")).toThrow(EngineNotStartedError);
  });

  it("空のお題と、打てない文字（全角・改行）はエラー", () => {
    expect(() => started("")).toThrow(EmptyReadingError);
    expect(() => started("ａ")).toThrow(UnsupportedCharacterError);
    expect(() => started("a\nb")).toThrow(UnsupportedCharacterError);
  });

  it("start し直すと、最初からになる", () => {
    const engine = started("ab");
    engine.handleKey("a");
    engine.start("cd", "cd");
    expect(engine.getProgress().completedKana).toBe(0);
    expect(engine.peekExpectedKey()).toBe("c");
  });
});
