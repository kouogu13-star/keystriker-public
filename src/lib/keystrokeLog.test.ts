import { describe, expect, it } from "vitest";
import { createKeystrokeLog, isTypingKey, shouldJudgeKey, type KeyInputLike } from "./keystrokeLog";

/** ふつうに1回押した「a」。テストごとに、変えたい項目だけ上書きする */
const plainA: KeyInputLike = {
  key: "a",
  repeat: false,
  isComposing: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
};

describe("shouldJudgeKey", () => {
  it("ふつうに1回押した1文字のキーは、判定する", () => {
    expect(shouldJudgeKey(plainA)).toBe(true);
    expect(shouldJudgeKey({ ...plainA, key: " " })).toBe(true);
  });

  it.each(["Shift", "Backspace", "Enter", "CapsLock", "Tab", "Escape", "ArrowLeft"])(
    "名前付きのキー %s は、判定にも記録にも数えない",
    (key) => {
      expect(shouldJudgeKey({ ...plainA, key })).toBe(false);
    },
  );

  it("押しっぱなしの連続（repeat）は、数えない", () => {
    expect(shouldJudgeKey({ ...plainA, repeat: true })).toBe(false);
  });

  it("IME の入力中（isComposing）は、数えない", () => {
    expect(shouldJudgeKey({ ...plainA, isComposing: true })).toBe(false);
    // IME 中に来る "Process" も、名前付きのキーとして外れる
    expect(shouldJudgeKey({ ...plainA, key: "Process" })).toBe(false);
  });

  it("Ctrl・Cmd・Alt と一緒に押したキーは、数えない（ショートカットを邪魔しない）", () => {
    expect(shouldJudgeKey({ ...plainA, ctrlKey: true })).toBe(false);
    expect(shouldJudgeKey({ ...plainA, metaKey: true })).toBe(false);
    expect(shouldJudgeKey({ ...plainA, altKey: true })).toBe(false);
  });
});

describe("isTypingKey", () => {
  it("1文字のキーは判定に回す（英字・記号・スペース）", () => {
    expect(isTypingKey("a")).toBe(true);
    expect(isTypingKey("-")).toBe(true);
    expect(isTypingKey(" ")).toBe(true);
  });

  it("名前付きのキーは外す（押してもミスに数えないため）", () => {
    expect(isTypingKey("Shift")).toBe(false);
    expect(isTypingKey("Enter")).toBe(false);
    expect(isTypingKey("Backspace")).toBe(false);
    expect(isTypingKey("Process")).toBe(false);
  });

  it("空の文字は外す", () => {
    expect(isTypingKey("")).toBe(false);
  });

  it("サロゲートペアの1文字は、1文字として扱う", () => {
    expect(isTypingKey("😀")).toBe(true);
  });
});

describe("createKeystrokeLog", () => {
  const input = { expectedKey: "a", pressedKey: "a", isCorrect: true, timestamp: 1000 };

  it("最初の1打は、間隔が null", () => {
    expect(createKeystrokeLog(input, null)).toEqual({ ...input, intervalMs: null });
  });

  it("2打目からは、直前の1打との差が間隔になる", () => {
    const first = createKeystrokeLog(input, null);
    const second = createKeystrokeLog({ ...input, pressedKey: "x", isCorrect: false, timestamp: 1250 }, first);
    expect(second.intervalMs).toBe(250);
    expect(second.isCorrect).toBe(false);
    expect(second.pressedKey).toBe("x");
  });

  it("時計が戻っても、間隔はマイナスにならない", () => {
    const first = createKeystrokeLog(input, null);
    expect(createKeystrokeLog({ ...input, timestamp: 900 }, first).intervalMs).toBe(0);
  });
});
