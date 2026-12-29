import { describe, expect, it } from "vitest";
import { JapaneseEngine } from "../engines/japanese/japaneseEngine";
import { attackResult, battleTimeEffect, cpuRushFrom, effectScale, EFFECT_BASE_WPM, matchStuns, weakPointsSpent, weakStunTotalMs } from "./battleRace";
import { cpuFinishMs, totalStunMs } from "./cpuRival";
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

  it.each([10, 18, 45, 85, 150])("%i WPM でも、攻撃3回で約6打ぶん、加速1回で約3.6打ぶん", (wpm) => {
    expect(Math.abs(effectInKeys(wpm).attack - 6)).toBeLessThan(0.15);
    expect(Math.abs(effectInKeys(wpm).rush - 3.6)).toBeLessThan(0.1);
  });

  it("どの速さでも、上限を使い切った後の攻撃は「効いた」と出ない（端数が残らない）", () => {
    for (let wpm = 5; wpm <= 200; wpm += 1) {
      const scale = effectScale(wpm);
      const attacks = [5_000.3, 12_000.7, 19_000.1, 26_000.9];
      const totalOf = (count: number) => totalStunMs(matchStuns("battle", [], attacks.slice(0, count), scale));
      expect(attackResult(true, totalOf(2), totalOf(3)), `${wpm} WPM の3回目`).toBe("hit");
      expect(totalOf(4), `${wpm} WPM の4回目`).toBe(totalOf(3));
      expect(attackResult(true, totalOf(3), totalOf(4))).toBe("capped");
    }
  });

  it("上限までの残りがごくわずかなら、効かなかったと伝える", () => {
    expect(attackResult(true, 1_000, 1_010)).toBe("capped");
    expect(attackResult(true, 1_000, 1_100)).toBe("hit");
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
