import { describe, expect, it } from "vitest";
import { shouldStartOnKey, type StartKeyInput } from "./startKey";

// 何も押していない素の Enter。各テストで1つだけ変える
const ENTER: StartKeyInput = {
  key: "Enter",
  repeat: false,
  isComposing: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  onButton: false,
};

describe("shouldStartOnKey", () => {
  it("カードなどボタン以外にフォーカスがあるとき、Enter で始める（キーボード付きタブレットで詰まらないように）", () => {
    expect(shouldStartOnKey(ENTER)).toBe(true);
  });

  it("ボタンの上の Enter は、ボタン自身に任せる（SOUND のオンオフを優先し、スタートを二重に始めない）", () => {
    expect(shouldStartOnKey({ ...ENTER, onButton: true })).toBe(false);
  });

  it("Enter 以外のキーでは始めない（Space はカードの選択に使う）", () => {
    expect(shouldStartOnKey({ ...ENTER, key: " " })).toBe(false);
    expect(shouldStartOnKey({ ...ENTER, key: "a" })).toBe(false);
  });

  it("日本語入力の確定の Enter と、押しっぱなしの連打では始めない", () => {
    expect(shouldStartOnKey({ ...ENTER, isComposing: true })).toBe(false);
    expect(shouldStartOnKey({ ...ENTER, repeat: true })).toBe(false);
  });

  it("Ctrl や Shift などとの組み合わせでは始めない", () => {
    expect(shouldStartOnKey({ ...ENTER, ctrlKey: true })).toBe(false);
    expect(shouldStartOnKey({ ...ENTER, shiftKey: true })).toBe(false);
    expect(shouldStartOnKey({ ...ENTER, altKey: true })).toBe(false);
    expect(shouldStartOnKey({ ...ENTER, metaKey: true })).toBe(false);
  });
});
