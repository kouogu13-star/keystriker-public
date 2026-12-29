import { describe, expect, it } from "vitest";
import { JapaneseEngine } from "../engines/japanese/japaneseEngine";
import { battleTimeEffect, cpuRushFrom, effectScale, EFFECT_BASE_WPM, matchStuns, weakPointsSpent, weakStunTotalMs } from "./battleRace";
import { cpuFinishMs } from "./cpuRival";
import { japaneseKit } from "./languageKit";
import { TOPICS } from "./topics";

// 遊び全体の決まり（docs/play-principles.md、2026-12-29）

describe("同じ速さなら、CPU と五分になる", () => {
  it("CPU の打数は、画面に見せているローマ字の打数と、どのお題でも同じ", () => {
    for (const topic of TOPICS) {
      const engine = japaneseKit.createEngine();
      engine.start(topic.text, topic.reading);
      expect(japaneseKit.strokeProgress(topic.reading).length, topic.text).toBe(engine.previewKeys?.().length);
    }
  });

  it("前の基本の打ち方（si・tu）で打っても、最後まで打てる", () => {
    const engine = new JapaneseEngine({ preferHepburn: true });
    engine.start("し", "し");
    expect(engine.handleKey("s").isCorrect).toBe(true);
    expect(engine.handleKey("i").isFinished).toBe(true);
  });
});

describe("攻撃と防御の効き目が、打つ速さで変わらない", () => {
  const KEYS = 100;
  const effectInKeys = (wpm: number) => {
    const pace = { wpm, reactionMs: 400 };
    const keyMs = 12_000 / wpm;
    const scale = effectScale(wpm);
    const at = (key: number): number => 400 + key * keyMs;
    const stuns = matchStuns("battle", [], [at(30), at(60), at(80)], scale);
    const effect = battleTimeEffect((s, r) => cpuFinishMs(pace, KEYS, s, r), stuns, [], [cpuRushFrom(at(40), scale)]);
    return { attack: effect.attackGainMs / keyMs, rush: effect.rushLossMs / keyMs };
  };

  it.each([10, 18, 45, 85, 150])("%i WPM でも、攻撃3回で6打ぶん、加速1回で3.6打ぶん", (wpm) => {
    expect(effectInKeys(wpm).attack).toBeCloseTo(6, 1);
    expect(effectInKeys(wpm).rush).toBeCloseTo(3.6, 1);
  });

  it("基準の速さでは、時間は変わらない。極端な速さでは範囲に収める", () => {
    expect(effectScale(EFFECT_BASE_WPM)).toBe(1);
    expect(effectScale(1)).toBe(6);
    expect(effectScale(1000)).toBe(0.3);
    expect(effectScale(0)).toBe(1);
  });

  it.each([7, 33, 41, 85, 97])("%i WPM でも、上限まで打てば弱点は使い切りになる", (wpm) => {
    const scale = effectScale(wpm);
    const starts = Array.from({ length: 12 }, (_, index) => 1_000.4 + index * 5_000.3);
    const stuns = matchStuns("race", starts, [], scale);
    expect(weakPointsSpent("race", weakStunTotalMs("race", starts, scale), stuns, scale)).toBe(true);
    expect(weakPointsSpent("race", weakStunTotalMs("race", starts.slice(0, 2), scale), stuns.slice(0, 2), scale)).toBe(false);
  });
});
