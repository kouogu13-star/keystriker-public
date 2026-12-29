import { afterEach, describe, expect, it, vi } from "vitest";
import { isMuted, KEY_PITCH_STREAK, keyPitchRate, playSound, resultSoundOf, setMuted, subscribeMuted, TONES } from "./sound";

describe("TONES", () => {
  it("どの音も、高さが1つ以上あり、音量は小さめ（0 より大きく 0.2 以下）", () => {
    for (const tone of Object.values(TONES)) {
      expect(tone.notes.length).toBeGreaterThan(0);
      expect(tone.step).toBeGreaterThan(0);
      expect(tone.volume).toBeGreaterThan(0);
      expect(tone.volume).toBeLessThanOrEqual(0.2);
    }
  });
});

describe("引き分けの音", () => {
  it("引き分けは専用の音。惜しい負けも大差の負けも、負けの音", () => {
    expect((["win", "draw", "loseClose", "loseFar"] as const).map(resultSoundOf)).toEqual(["win", "draw", "lose", "lose"]);
  });

  it("上がりも下がりもしない。勝ちの音とも負けの音とも違う", () => {
    expect(new Set(TONES.draw.notes).size).toBe(1);
    expect(TONES.draw.notes).not.toEqual(TONES.lose.notes);
    expect(TONES.draw.notes).not.toEqual(TONES.win.notes);
  });
});

describe("keyPitchRate（ミスなしが続くと、打鍵音が高くなる）", () => {
  it("打ち始めとミスの直後は元の高さ。続くほど上がり、下がることはない", () => {
    expect(keyPitchRate(0)).toBe(1);
    expect(keyPitchRate(KEY_PITCH_STREAK - 1)).toBe(1);
    expect(keyPitchRate(KEY_PITCH_STREAK)).toBeGreaterThan(1);
    for (let streak = 1; streak < 200; streak += 1) {
      expect(keyPitchRate(streak)).toBeGreaterThanOrEqual(keyPitchRate(streak - 1));
    }
  });

  it("どれだけ続いても、1.5倍（5度）までで止まる", () => {
    expect(keyPitchRate(10_000)).toBeCloseTo(1.498, 2);
  });
});

describe("音を消す設定", () => {
  it("切り替えると、知らせが来て、値が変わる", () => {
    let calls = 0;
    const unsubscribe = subscribeMuted(() => {
      calls += 1;
    });
    setMuted(true);
    expect(isMuted()).toBe(true);
    setMuted(false);
    expect(isMuted()).toBe(false);
    unsubscribe();
    setMuted(true);
    expect(calls).toBe(2);
    setMuted(false);
  });

  it("音が使えない環境（テスト）でも、鳴らそうとして落ちない", () => {
    expect(() => playSound("key")).not.toThrow();
  });
});

describe("音の準備に失敗する環境（AudioContext が作れない）", () => {
  // 状態（作れなかったことを覚えたか）はモジュールの中にあるので、毎回読み込み直す
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("鳴らそうとしても投げず、作り直しは1回だけ試みる（キーごとに例外を出さない）", async () => {
    vi.resetModules();
    let attempts = 0;
    class BrokenAudioContext {
      constructor() {
        attempts += 1;
        throw new DOMException("作れない", "NotSupportedError");
      }
    }
    vi.stubGlobal("window", { AudioContext: BrokenAudioContext });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const sound = await import("./sound");
    sound.setMuted(false);

    expect(() => sound.prepareSound()).not.toThrow();
    expect(() => sound.playSound("key")).not.toThrow();
    expect(() => sound.playSound("win")).not.toThrow();

    expect(attempts).toBe(1);
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it("音を組み立てる途中で失敗しても、投げない", async () => {
    vi.resetModules();
    class ClosedAudioContext {
      state = "running";
      currentTime = 0;
      createOscillator(): never {
        throw new DOMException("閉じている", "InvalidStateError");
      }
    }
    vi.stubGlobal("window", { AudioContext: ClosedAudioContext });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const sound = await import("./sound");
    sound.setMuted(false);

    expect(() => sound.playSound("key")).not.toThrow();
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});
