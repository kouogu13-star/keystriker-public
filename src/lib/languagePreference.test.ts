import { afterEach, describe, expect, it, vi } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { LANGUAGE_STORAGE_KEY, readLanguage, writeLanguage } from "./languagePreference";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    data,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("languagePreference", () => {
  it("保存が無ければ日本語", () => {
    expect(readLanguage(() => memoryStorage())).toBe("ja");
  });

  it("保存した言葉を読める", () => {
    const storage = memoryStorage();
    writeLanguage(() => storage, "en");
    expect(storage.data.get(LANGUAGE_STORAGE_KEY)).toBe("en");
    expect(readLanguage(() => storage)).toBe("en");
  });

  it("知らない値（手で書き換えたなど）は日本語にする", () => {
    expect(readLanguage(() => memoryStorage({ [LANGUAGE_STORAGE_KEY]: "fr" }))).toBe("ja");
  });

  it("ブラウザが保存を許さないとき（DOMException）は、黙って日本語にする", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    expect(readLanguage(blocked)).toBe("ja");
    expect(() => writeLanguage(blocked, "en")).not.toThrow();
    expect(error).not.toHaveBeenCalled();
  });

  it("想定外のエラーは、日本語にしたうえでコンソールに残す（握りつぶさない）", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = () => {
      throw new TypeError("bug");
    };
    expect(readLanguage(broken)).toBe("ja");
    expect(error).toHaveBeenCalledTimes(1);
  });
});
