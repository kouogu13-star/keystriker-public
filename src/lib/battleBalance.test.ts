import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import {
  BATTLE_STUN_TOTAL_CAP_MS,
  battleStep,
  CPU_RUSH_MS,
  CPU_RUSH_RATE,
  cpuRushFrom,
  matchStuns,
  pickGuardWord,
  startBattle,
} from "./battleRace";
import { cpuFinishMs, type CpuPace, type RushInterval } from "./cpuRival";
import { kitFor } from "./languageKit";
import { pickMatchItems, seededRandom } from "./match";
import { topicsFor } from "./topics";
import type { Language } from "../types/typing";

// BATTLE RACE の釣り合いを、たくさんの試合で確かめる（2026-11-23）。
// 人の打ち方は単純な形にする: 1キーの時間は WPM で決まった一定の値、キーごとに missRate の割合でミスし、
// ミスすると1キー分の時間を失う（間違えたキー + 打ち直し）。打ち始めは 0.5秒。CPU は通常の動き方（反応 0.4秒）。
// 同じお題・同じ人の打ち方で、通常レースと BATTLE RACE の CPU のタイムを比べる。

interface Player {
  readonly wpm: number;
  readonly missRate: number;
}

interface MatchOutcome {
  readonly playerMs: number;
  readonly raceCpuMs: number;
  readonly battleCpuMs: number;
  readonly attacks: number;
  readonly guardFailed: boolean;
}

const PLAYER_REACTION_MS = 500;

function simulateMatch(language: Language, seed: number, player: Player, cpu: CpuPace): MatchOutcome {
  const random = seededRandom(seed);
  const kit = kitFor(language);
  const words = pickMatchItems(topicsFor(language), seed).map((topic) => kit.strokeProgress(topic.reading).length);
  const totalKeys = words.reduce((sum, keys) => sum + keys, 0);
  const keyMs = 60_000 / (player.wpm * 5);
  let state = startBattle(pickGuardWord(words.length, random));
  const attackStarts: number[] = [];
  let rushes: RushInterval[] = [];
  let now = PLAYER_REACTION_MS - keyMs;
  words.forEach((keys, wordIndex) => {
    for (let key = 0; key < keys; key += 1) {
      if (random() < player.missRate) {
        now += keyMs;
        const step = battleStep(state, { wordIndex, isCorrect: false, wordFinished: false });
        state = step.state;
        const running = now < cpuFinishMs(cpu, totalKeys, matchStuns("battle", [], attackStarts), rushes);
        if (step.guardFailed && running) {
          rushes = [cpuRushFrom(now)];
        }
      }
      now += keyMs;
      const step = battleStep(state, { wordIndex, isCorrect: true, wordFinished: key === keys - 1 });
      state = step.state;
      const running = now < cpuFinishMs(cpu, totalKeys, matchStuns("battle", [], attackStarts), rushes);
      if (step.attack && running) {
        attackStarts.push(now);
      }
    }
  });
  return {
    playerMs: now,
    raceCpuMs: cpuFinishMs(cpu, totalKeys),
    battleCpuMs: cpuFinishMs(cpu, totalKeys, matchStuns("battle", [], attackStarts), rushes),
    attacks: attackStarts.length,
    guardFailed: state.guard === "failed",
  };
}

function simulateMany(language: Language, player: Player, cpuWpm: number, matches: number): MatchOutcome[] {
  const cpu: CpuPace = { wpm: cpuWpm, reactionMs: 400 };
  return Array.from({ length: matches }, (_, index) => simulateMatch(language, 1000 + index * 7919, player, cpu));
}

function winRate(outcomes: readonly MatchOutcome[], pick: (outcome: MatchOutcome) => number): number {
  return outcomes.filter((outcome) => outcome.playerMs < pick(outcome)).length / outcomes.length;
}

describe("BATTLE RACE の釣り合い（たくさんの試合で）", () => {
  const languages: readonly Language[] = ["ja", "en"];

  it("CPU のタイムの変わり幅は、得しても損しても決めた範囲に収まる（ひるみ最大 1.5秒、加速で最大 0.9秒）", () => {
    const maxRushGain = CPU_RUSH_MS * (CPU_RUSH_RATE - 1);
    for (const language of languages) {
      for (const player of [
        { wpm: 30, missRate: 0.02 },
        { wpm: 45, missRate: 0.08 },
        { wpm: 70, missRate: 0.15 },
      ]) {
        for (const outcome of simulateMany(language, player, player.wpm, 150)) {
          const diff = outcome.battleCpuMs - outcome.raceCpuMs;
          expect(diff).toBeLessThanOrEqual(BATTLE_STUN_TOTAL_CAP_MS + 1);
          expect(diff).toBeGreaterThanOrEqual(-maxRushGain - 1);
        }
      }
    }
  });

  it("ミスの少ない人ほど、BATTLE RACE で勝ちやすくなる（正確さが勝ち負けに効く）", () => {
    for (const language of languages) {
      const careful = simulateMany(language, { wpm: 45, missRate: 0.02 }, 47, 300);
      const sloppy = simulateMany(language, { wpm: 45, missRate: 0.12 }, 40, 300);
      const carefulGain = winRate(careful, (o) => o.battleCpuMs) - winRate(careful, (o) => o.raceCpuMs);
      const sloppyGain = winRate(sloppy, (o) => o.battleCpuMs) - winRate(sloppy, (o) => o.raceCpuMs);
      expect(carefulGain).toBeGreaterThan(sloppyGain);
      // ミスの少ない人は、コンボ攻撃が1試合に平均1回以上出る
      expect(careful.reduce((sum, o) => sum + o.attacks, 0) / careful.length).toBeGreaterThan(1);
    }
  });

  it("速さの差が大きい試合は、バトルでひっくり返らない（速さが一番効く）", () => {
    for (const language of languages) {
      // 自分 45 WPM・ミス少なめ、CPU 70 WPM: 通常レースでも BATTLE RACE でも勝てない
      const outcomes = simulateMany(language, { wpm: 45, missRate: 0.02 }, 70, 200);
      expect(winRate(outcomes, (o) => o.battleCpuMs)).toBe(0);
    }
  });
});
