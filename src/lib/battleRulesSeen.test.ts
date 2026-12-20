import { afterEach, describe, expect, it, vi } from "vitest";
import { BATTLE_RULES_SEEN_KEY, hasSeenBattleRules, markBattleRulesSeen } from "./battleRulesSeen";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

function throwingStorage(error: unknown) {
  return {
    getItem: (): string | null => {
      throw error;
    },
    setItem: (): void => {
      throw error;
    },
  };
}

describe("battleRulesSeen", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("まだ何も残していなければ、見ていない", () => {
    const storage = memoryStorage();
    expect(hasSeenBattleRules(() => storage)).toBe(false);
  });

  it("見たことを残すと、見たことになる", () => {
    const storage = memoryStorage();
    markBattleRulesSeen(() => storage);
    expect(hasSeenBattleRules(() => storage)).toBe(true);
    expect(storage.data.get(BATTLE_RULES_SEEN_KEY)).toBe("1");
  });

  it("1 以外の値が入っていたら、見ていない扱い", () => {
    const storage = memoryStorage();
    storage.setItem(BATTLE_RULES_SEEN_KEY, "yes");
    expect(hasSeenBattleRules(() => storage)).toBe(false);
  });

  it("ブラウザが保存を許さないとき（DOMException）は、黙って見ていない扱いにする", () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const storage = throwingStorage(new DOMException("denied", "SecurityError"));
    expect(hasSeenBattleRules(() => storage)).toBe(false);
    expect(() => markBattleRulesSeen(() => storage)).not.toThrow();
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("想定外のエラーは止めずに、コンソールに残す", () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const storage = throwingStorage(new TypeError("想定外"));
    expect(hasSeenBattleRules(() => storage)).toBe(false);
    markBattleRulesSeen(() => storage);
    expect(errorLog).toHaveBeenCalledTimes(2);
  });
});
