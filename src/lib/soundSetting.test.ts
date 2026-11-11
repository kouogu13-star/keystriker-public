// 効果音の設定（鳴らす・消す）を、保存場所が使えるとき・使えないときで確かめる（2026-11-11）。
// sound.ts は読んだ設定をファイルの中に覚えるので、テストごとに読み込み直して、まっさらな状態から始める。

import { afterEach, describe, expect, it, vi } from "vitest";

type SoundModule = typeof import("./sound");

/** 保存場所の代わり。読むとき・書くときに、決めたエラーを投げられる */
function fakeStorage(options: { readonly stored?: string; readonly readError?: unknown; readonly writeError?: unknown }) {
  const written: string[] = [];
  return {
    written,
    storage: {
      getItem: (): string | null => {
        if (options.readError !== undefined) {
          throw options.readError;
        }
        return options.stored ?? null;
      },
      setItem: (_key: string, value: string): void => {
        if (options.writeError !== undefined) {
          throw options.writeError;
        }
        written.push(value);
      },
    },
  };
}

/** 保存場所を差し替えてから、sound.ts を読み込み直す */
async function loadSound(storage: unknown): Promise<SoundModule> {
  vi.resetModules();
  vi.stubGlobal("localStorage", storage);
  return import("./sound");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("効果音の設定を覚える", () => {
  it("覚えている設定が「消す」なら、最初から消している", async () => {
    const sound = await loadSound(fakeStorage({ stored: "1" }).storage);
    expect(sound.isMuted()).toBe(true);
  });

  it("何も覚えていなければ、鳴らす", async () => {
    const sound = await loadSound(fakeStorage({}).storage);
    expect(sound.isMuted()).toBe(false);
  });

  it("切り替えると、保存場所に書く（消す = 1、鳴らす = 0）", async () => {
    const fake = fakeStorage({});
    const sound = await loadSound(fake.storage);
    sound.setMuted(true);
    sound.setMuted(false);
    expect(fake.written).toEqual(["1", "0"]);
  });
});

describe("保存場所が使えないとき（シークレットウィンドウの設定など）", () => {
  it("読めなくても落ちず、鳴らす設定で始める。起きうることなので、コンソールにも出さない", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const blocked = new DOMException("blocked", "SecurityError");
    const sound = await loadSound(fakeStorage({ readError: blocked }).storage);
    expect(sound.isMuted()).toBe(false);
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("保存できなくても、切り替えは効き、知らせも届く", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const full = new DOMException("full", "QuotaExceededError");
    const sound = await loadSound(fakeStorage({ writeError: full }).storage);
    let calls = 0;
    sound.subscribeMuted(() => {
      calls += 1;
    });
    expect(() => sound.setMuted(true)).not.toThrow();
    expect(sound.isMuted()).toBe(true);
    expect(calls).toBe(1);
    expect(errorLog).not.toHaveBeenCalled();
  });
});

describe("想定外のエラー（作りの間違い）", () => {
  it("握りつぶさずコンソールに残す。それでも画面は止めず、切り替えは効く", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const bug = new TypeError("bug");
    const sound = await loadSound(fakeStorage({ writeError: bug }).storage);
    expect(() => sound.setMuted(true)).not.toThrow();
    expect(sound.isMuted()).toBe(true);
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(errorLog.mock.calls[0]?.[1]).toBe(bug);
  });

  it("読むときの想定外のエラーも、コンソールに残して、鳴らす設定で始める", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const sound = await loadSound(fakeStorage({ readError: new TypeError("bug") }).storage);
    expect(sound.isMuted()).toBe(false);
    expect(errorLog).toHaveBeenCalledTimes(1);
  });
});
