import { describe, expect, it } from "vitest";
import { isMuted, playSound, setMuted, subscribeMuted, TONES } from "./sound";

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
