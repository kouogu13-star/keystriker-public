import { describe, expect, it } from "vitest";
import { createKeystrokeLog, isTypingKey } from "./keystrokeLog";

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
