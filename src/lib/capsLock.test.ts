import { describe, expect, it } from "vitest";
import { isCapsLockOn, isWarningStatus } from "./capsLock";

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

describe("isWarningStatus", () => {
  const base = { finished: false, imeOn: false, capsLockOn: false };

  it("IME か CapsLock がオンなら警告", () => {
    expect(isWarningStatus({ ...base, imeOn: true })).toBe(true);
    expect(isWarningStatus({ ...base, capsLockOn: true })).toBe(true);
    expect(isWarningStatus(base)).toBe(false);
  });

  it("打ち切った後は、警告の状態が残っていても警告にしない（文が「完了」になるため）", () => {
    expect(isWarningStatus({ finished: true, imeOn: true, capsLockOn: true })).toBe(false);
  });
});
