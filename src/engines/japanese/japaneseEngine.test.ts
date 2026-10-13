import { describe, expect, it } from "vitest";
import {
  EmptyReadingError,
  EngineNotStartedError,
  JapaneseEngine,
  UnsupportedCharacterError,
} from "./japaneseEngine";
import { SUPPORTED_COMBOS, SUPPORTED_KANA, getComboCandidates, getRomajiCandidates } from "./romajiTable";

/** 文字列を1キーずつ打ち、各キーの結果を返す */
function typeKeys(engine: JapaneseEngine, keys: string) {
  return Array.from(keys).map((key) => engine.handleKey(key));
}

/** 読みをセットした状態のエンジンを作る */
function startedEngine(reading: string): JapaneseEngine {
  const engine = new JapaneseEngine();
  engine.start(reading, reading);
  return engine;
}

describe("基本の流れ", () => {
  it("「ねこ」を neko で打ち切れる", () => {
    const engine = startedEngine("ねこ");
    const results = typeKeys(engine, "neko");
    expect(results.map((r) => r.isCorrect)).toEqual([true, true, true, true]);
    // 最後の1打で、はじめて打ち切りになる
    expect(results.map((r) => r.isFinished)).toEqual([false, false, false, true]);
    expect(engine.isFinished()).toBe(true);
  });

  it("language は ja", () => {
    expect(new JapaneseEngine().language).toBe("ja");
  });
});

describe("打ち方が複数あるかな", () => {
  const cases: ReadonlyArray<readonly [string, string]> = [
    ["し", "si"],
    ["し", "shi"],
    ["ち", "ti"],
    ["ち", "chi"],
    ["つ", "tu"],
    ["つ", "tsu"],
    ["ふ", "hu"],
    ["ふ", "fu"],
    ["じ", "zi"],
    ["じ", "ji"],
  ];

  it.each(cases)("「%s」は %s で打ち切れる", (kana, romaji) => {
    const engine = startedEngine(kana);
    const results = typeKeys(engine, romaji);
    expect(results.every((r) => r.isCorrect)).toBe(true);
    expect(results.at(-1)?.isFinished).toBe(true);
  });

  it("かなごとに、打ち方を使い分けてもよい（しち を shiti や sichi で）", () => {
    for (const keys of ["shiti", "sichi", "shichi", "siti"]) {
      const engine = startedEngine("しち");
      const results = typeKeys(engine, keys);
      expect(results.every((r) => r.isCorrect), keys).toBe(true);
      expect(engine.isFinished(), keys).toBe(true);
    }
  });
});

describe("ミスタイプ", () => {
  it("間違いキーは弾かれ、状態は進まない（打ち直せる）", () => {
    const engine = startedEngine("ねこ");
    expect(engine.handleKey("x")).toEqual({ isCorrect: false, isFinished: false });
    expect(engine.peekExpectedKey()).toBe("n");
    expect(engine.getProgress()).toEqual({ completedKana: 0, totalKana: 2, typedInCurrentKana: "" });

    const results = typeKeys(engine, "neko");
    expect(results.at(-1)?.isFinished).toBe(true);
  });

  it("打ちかけの途中でミスしても、打ちかけは保たれる", () => {
    const engine = startedEngine("し");
    expect(engine.handleKey("s").isCorrect).toBe(true);
    expect(engine.handleKey("x").isCorrect).toBe(false);
    expect(engine.getProgress().typedInCurrentKana).toBe("s");
    expect(engine.handleKey("h").isCorrect).toBe(true);
    expect(engine.handleKey("i")).toEqual({ isCorrect: true, isFinished: true });
  });

  it("途中まで打った打ち方を、別の打ち方に混ぜられない（ち: c の後に t は不可）", () => {
    const engine = startedEngine("ち");
    expect(engine.handleKey("c").isCorrect).toBe(true);
    expect(engine.handleKey("t").isCorrect).toBe(false);
    expect(engine.handleKey("h").isCorrect).toBe(true);
    expect(engine.handleKey("i")).toEqual({ isCorrect: true, isFinished: true });
  });

  it("次のかなのキーを、先に打つことはできない", () => {
    const engine = startedEngine("ねこ");
    // 「ね」の途中で「こ」の頭文字（k）を打っても不正解
    expect(engine.handleKey("n").isCorrect).toBe(true);
    expect(engine.handleKey("k").isCorrect).toBe(false);
  });
});

describe("キーの扱い", () => {
  it("大文字（Shift や CapsLock）でも受け付ける", () => {
    const engine = startedEngine("ねこ");
    const results = typeKeys(engine, "NEKO");
    expect(results.at(-1)?.isFinished).toBe(true);
  });

  it("Enter や Shift などのキー名は不正解として扱い、状態を変えない", () => {
    const engine = startedEngine("ねこ");
    for (const key of ["Enter", "Shift", "Backspace", "Tab", ""]) {
      expect(engine.handleKey(key), `キー: "${key}"`).toEqual({ isCorrect: false, isFinished: false });
    }
    expect(engine.peekExpectedKey()).toBe("n");
  });

  it("数字・記号・全角文字は不正解", () => {
    const engine = startedEngine("ねこ");
    for (const key of ["1", "-", " ", "ｎ", "ね"]) {
      expect(engine.handleKey(key).isCorrect, `キー: "${key}"`).toBe(false);
    }
    expect(engine.getProgress().typedInCurrentKana).toBe("");
  });
});

describe("打ち切った後", () => {
  it("さらに打たれたキーは無視する（isFinished は true のまま）", () => {
    const engine = startedEngine("あ");
    expect(engine.handleKey("a")).toEqual({ isCorrect: true, isFinished: true });
    expect(engine.handleKey("a")).toEqual({ isCorrect: false, isFinished: true });
    expect(engine.peekExpectedKey()).toBeNull();
  });
});

describe("start() の前", () => {
  it("handleKey() は使い方のミスとして例外を投げる", () => {
    expect(() => new JapaneseEngine().handleKey("a")).toThrow(EngineNotStartedError);
  });

  it("peekExpectedKey() は null、isFinished() は false", () => {
    const engine = new JapaneseEngine();
    expect(engine.peekExpectedKey()).toBeNull();
    expect(engine.isFinished()).toBe(false);
    expect(engine.getProgress()).toEqual({ completedKana: 0, totalKana: 0, typedInCurrentKana: "" });
  });
});

describe("start() の検証", () => {
  it("対応していない文字で、何文字目かを教える", () => {
    const engine = new JapaneseEngine();
    expect(() => engine.start("かゐ", "かゐ")).toThrow(UnsupportedCharacterError);
    expect(() => engine.start("かゐ", "かゐ")).toThrow(/「ゐ」（2 文字目）/);
  });

  it("漢字・英字・カタカナ・記号は、読みとして受け付けない", () => {
    const engine = new JapaneseEngine();
    for (const reading of ["猫", "cat", "ネコ", "ねこ!", "ね こ"]) {
      expect(() => engine.start(reading, reading), reading).toThrow(UnsupportedCharacterError);
    }
  });

  it("読みが空なら EmptyReadingError", () => {
    expect(() => new JapaneseEngine().start("", "")).toThrow(EmptyReadingError);
  });

  it("画面に出すお題（text）と、打つ内容（reading）は別々でよい", () => {
    const engine = new JapaneseEngine();
    engine.start("猫", "ねこ");
    expect(typeKeys(engine, "neko").at(-1)?.isFinished).toBe(true);
  });

  it("start() が失敗しても、前の状態は壊れない", () => {
    const engine = startedEngine("ねこ");
    engine.handleKey("n");
    expect(() => engine.start("ゐ", "ゐ")).toThrow(UnsupportedCharacterError);
    expect(engine.peekExpectedKey()).toBe("e");
    expect(typeKeys(engine, "eko").at(-1)?.isFinished).toBe(true);
  });

  it("start() をもう一度呼ぶと、最初からやり直せる", () => {
    const engine = startedEngine("あ");
    engine.handleKey("a");
    expect(engine.isFinished()).toBe(true);
    engine.start("い", "い");
    expect(engine.isFinished()).toBe(false);
    expect(engine.peekExpectedKey()).toBe("i");
  });
});

describe("進み具合と、次に押すべきキー", () => {
  it("getProgress() が、打ち切ったかな数と打ちかけを返す", () => {
    const engine = startedEngine("ねこ");
    expect(engine.getProgress()).toEqual({ completedKana: 0, totalKana: 2, typedInCurrentKana: "" });
    engine.handleKey("n");
    expect(engine.getProgress()).toEqual({ completedKana: 0, totalKana: 2, typedInCurrentKana: "n" });
    engine.handleKey("e");
    expect(engine.getProgress()).toEqual({ completedKana: 1, totalKana: 2, typedInCurrentKana: "" });
    typeKeys(engine, "ko");
    expect(engine.getProgress()).toEqual({ completedKana: 2, totalKana: 2, typedInCurrentKana: "" });
  });

  it("peekExpectedKey() は、基本の打ち方の次のキーを返す（ねこ）", () => {
    const engine = startedEngine("ねこ");
    const expected: (string | null)[] = [];
    for (const key of "neko") {
      expected.push(engine.peekExpectedKey());
      engine.handleKey(key);
    }
    expected.push(engine.peekExpectedKey());
    expect(expected).toEqual(["n", "e", "k", "o", null]);
  });

  it("候補が複数あるときは、打った分に合う候補の次のキーを返す（し）", () => {
    const engine = startedEngine("し");
    expect(engine.peekExpectedKey()).toBe("s");
    engine.handleKey("s");
    expect(engine.peekExpectedKey()).toBe("i"); // si と shi のうち、先頭の si に合わせる
    engine.handleKey("h");
    expect(engine.peekExpectedKey()).toBe("i"); // shi の続き
  });
});

describe("テーブルの全かなを通した確認", () => {
  it("すべてのかなが、すべての打ち方で打ち切れる", () => {
    for (const kana of SUPPORTED_KANA) {
      for (const candidate of getRomajiCandidates(kana) ?? []) {
        const engine = startedEngine(kana);
        const results = typeKeys(engine, candidate);
        expect(results.every((r) => r.isCorrect), `「${kana}」を ${candidate}`).toBe(true);
        expect(results.at(-1)?.isFinished, `「${kana}」を ${candidate}`).toBe(true);
      }
    }
  });

  it("すべての拗音などの組が、すべての打ち方で打ち切れる", () => {
    for (const combo of SUPPORTED_COMBOS) {
      const [first = "", second = ""] = Array.from(combo);
      for (const candidate of getComboCandidates(first, second) ?? []) {
        const engine = startedEngine(combo);
        const results = typeKeys(engine, candidate);
        expect(results.every((r) => r.isCorrect), `「${combo}」を ${candidate}`).toBe(true);
        expect(results.at(-1)?.isFinished, `「${combo}」を ${candidate}`).toBe(true);
      }
    }
  });

  it("全かなを基本の打ち方でつなげて、1つのお題として打ち切れる", () => {
    const primary = SUPPORTED_KANA.map((kana) => getRomajiCandidates(kana)?.[0] ?? "").join("");
    const engine = startedEngine(SUPPORTED_KANA.join(""));
    const results = typeKeys(engine, primary);
    expect(results.every((r) => r.isCorrect)).toBe(true);
    expect(results.at(-1)?.isFinished).toBe(true);
  });

  it("基本の打ち方で打つ間、peekExpectedKey() は常に、押すべきキーと一致する", () => {
    const primary = SUPPORTED_KANA.map((kana) => getRomajiCandidates(kana)?.[0] ?? "").join("");
    const engine = startedEngine(SUPPORTED_KANA.join(""));
    for (const key of primary) {
      expect(engine.peekExpectedKey()).toBe(key);
      engine.handleKey(key);
    }
    expect(engine.peekExpectedKey()).toBeNull();
  });
});
