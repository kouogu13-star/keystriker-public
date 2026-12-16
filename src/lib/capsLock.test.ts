import { describe, expect, it } from "vitest";
import { isCapsLockOn } from "./capsLock";

describe("isCapsLockOn", () => {
  it("CapsLock がオンなら true、オフなら false", () => {
    expect(isCapsLockOn({ getModifierState: (k) => k === "CapsLock" })).toBe(true);
    expect(isCapsLockOn({ getModifierState: () => false })).toBe(false);
  });

  it("CapsLock 以外のキーの状態には反応しない", () => {
    expect(isCapsLockOn({ getModifierState: (k) => k === "NumLock" })).toBe(false);
  });

  it("getModifierState が無い環境では false（誤って警告を出さない）", () => {
    expect(isCapsLockOn({})).toBe(false);
  });
});
