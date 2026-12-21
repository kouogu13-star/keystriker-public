import { describe, expect, it } from "vitest";
import { HEAVY_TEST_TIMEOUT_MS } from "./testTimeouts";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import {
  BATTLE_STUN_TOTAL_CAP_MS,
  BATTLE_WEAK_STUN_TOTAL_CAP_MS,
  battleStep,
  COMBO_ATTACK_STUN_MS,
  CPU_RUSH_MS,
  CPU_RUSH_RATE,
  cpuRushFrom,
  matchStuns,
  pickGuardWord,
  startBattle,
} from "./battleRace";
import { cpuFinishMs, type CpuPace, type RushInterval } from "./cpuRival";
import { WEAK_POINT_STUN_TOTAL_CAP_MS } from "./cpuSpeed";
import { kitFor } from "./languageKit";
import { pickMatchItems, seededRandom } from "./match";
import { topicsFor } from "./topics";
import type { Language } from "../types/typing";

// BATTLE RACE の釣り合いを、たくさんの試合で確かめる（2026-11-23）。
// 人の打ち方は単純な形にする: 1キーの時間は WPM で決まった一定の値、キーごとに missRate の割合でミスし、
// ミスすると1キー分の時間を失う（間違えたキー + 打ち直し）。打ち始めは 0.5秒。CPU は通常の動き方（反応 0.4秒）。
// 同じお題・同じ人の打ち方で、通常レースと BATTLE RACE の CPU のタイムを比べる。
// ◆（苦手キー）のひるみは、weakStartsMs で決まった時刻に打ったことにする（通常レースにも BATTLE RACE にも同じだけ入れる）

interface Player {
  readonly wpm: number;
  readonly missRate: number;
}

interface MatchOutcome {
  readonly playerMs: number;
  readonly raceCpuMs: number;
  readonly battleCpuMs: number;
  /** BATTLE RACE で、コンボ攻撃だけを抜いた CPU のタイム（◆ と加速はそのまま）。コンボ攻撃が足した分を見るための比べ先 */
  readonly battleNoComboCpuMs: number;
  readonly attacks: number;
}

const PLAYER_REACTION_MS = 500;

function simulateMatch(
  language: Language,
  seed: number,
  player: Player,
  cpu: CpuPace,
  weakStartsMs: readonly number[],
): MatchOutcome {
  const random = seededRandom(seed);
  const kit = kitFor(language);
  const words = pickMatchItems(topicsFor(language), seed).map((topic) => kit.strokeProgress(topic.reading).length);
  const totalKeys = words.reduce((sum, keys) => sum + keys, 0);
  const keyMs = 60_000 / (player.wpm * 5);
  let state = startBattle(pickGuardWord(words.length, random));
  const attackStarts: number[] = [];
  let rushes: RushInterval[] = [];
  const cpuStillRunning = (at: number): boolean =>
    at < cpuFinishMs(cpu, totalKeys, matchStuns("battle", weakStartsMs, attackStarts), rushes);
  let now = PLAYER_REACTION_MS - keyMs;
  words.forEach((keys, wordIndex) => {
    for (let key = 0; key < keys; key += 1) {
      if (random() < player.missRate) {
        now += keyMs;
        const step = battleStep(state, { wordIndex, isCorrect: false, wordFinished: false });
        state = step.state;
        if (step.guardFailed && cpuStillRunning(now)) {
          rushes = [cpuRushFrom(now)];
        }
      }
      now += keyMs;
      const step = battleStep(state, { wordIndex, isCorrect: true, wordFinished: key === keys - 1 });
      state = step.state;
      if (step.attack && cpuStillRunning(now)) {
        attackStarts.push(now);
      }
    }
  });
  return {
    playerMs: now,
    raceCpuMs: cpuFinishMs(cpu, totalKeys, matchStuns("race", weakStartsMs, [])),
    battleCpuMs: cpuFinishMs(cpu, totalKeys, matchStuns("battle", weakStartsMs, attackStarts), rushes),
    battleNoComboCpuMs: cpuFinishMs(cpu, totalKeys, matchStuns("battle", weakStartsMs, []), rushes),
    attacks: attackStarts.length,
  };
}

function simulateMany(
  language: Language,
  player: Player,
  cpuWpm: number,
  matches: number,
  weakStartsMs: readonly number[] = [],
): MatchOutcome[] {
  const cpu: CpuPace = { wpm: cpuWpm, reactionMs: 400 };
  return Array.from({ length: matches }, (_, index) =>
    simulateMatch(language, 1000 + index * 7919, player, cpu, weakStartsMs),
  );
}

function winRate(outcomes: readonly MatchOutcome[], pick: (outcome: MatchOutcome) => number): number {
  return outcomes.filter((outcome) => outcome.playerMs < pick(outcome)).length / outcomes.length;
}

const LANGUAGES: readonly Language[] = ["ja", "en"];
// 試合の前半で ◆ を6回打った人（0.2秒 × 6 で、◆ だけの上限 1.0秒を使い切る）
const WEAK_SPENT_EARLY: readonly number[] = [1500, 3000, 4500, 6000, 7500, 9000];
const MAX_RUSH_GAIN_MS = CPU_RUSH_MS * (CPU_RUSH_RATE - 1);
// BATTLE RACE の ◆ は、通常レースより 0.5秒 少ない（コンボ攻撃が出なければ、その分だけ CPU のタイムが短い）
const BATTLE_WEAK_REDUCTION_MS = WEAK_POINT_STUN_TOTAL_CAP_MS - BATTLE_WEAK_STUN_TOTAL_CAP_MS;

// 試合やキーをたくさん回すので、PCが一時的に遅いと 5秒の決まりの時間を超えることがある（2026-12-20 に、
// 答えは正しいまま時間切れだけで落ちた）。中身は変えず、このまとまりだけ時間の上限を延ばす
describe("BATTLE RACE の釣り合い（たくさんの試合で）", { timeout: HEAVY_TEST_TIMEOUT_MS }, () => {
  it("CPU のタイムの変わり幅は、決めた範囲に収まる（ひるみで最大 +1.5秒、加速で最大 −0.9秒）", () => {
    for (const language of LANGUAGES) {
      for (const player of [
        { wpm: 30, missRate: 0.02 },
        { wpm: 45, missRate: 0.08 },
        { wpm: 70, missRate: 0.15 },
      ]) {
        for (const outcome of simulateMany(language, player, player.wpm, 150)) {
          const diff = outcome.battleCpuMs - outcome.raceCpuMs;
          expect(diff).toBeLessThanOrEqual(BATTLE_STUN_TOTAL_CAP_MS + 1);
          expect(diff).toBeGreaterThanOrEqual(-MAX_RUSH_GAIN_MS - 1);
        }
      }
    }
  });

  it("◆ を使い切った人でも、コンボ攻撃は2回（1.0秒）効く（◆ と上限を取り合っても範囲に収まる）", () => {
    for (const language of LANGUAGES) {
      const outcomes = simulateMany(language, { wpm: 45, missRate: 0.02 }, 45, 200, WEAK_SPENT_EARLY);
      for (const outcome of outcomes) {
        // 通常レースの CPU のタイムには ◆ の 1.0秒が入り、BATTLE RACE の ◆ は 0.5秒まで。
        // 差は、合計の上限 1.5秒 − 通常レースの ◆ 1.0秒 = +0.5秒 まで（◆ が 0.5秒 少ない分を、コンボ攻撃の 1.0秒 が埋める）
        const diff = outcome.battleCpuMs - outcome.raceCpuMs;
        expect(diff).toBeLessThanOrEqual(BATTLE_STUN_TOTAL_CAP_MS - WEAK_POINT_STUN_TOTAL_CAP_MS + 1);
        expect(diff).toBeGreaterThanOrEqual(-MAX_RUSH_GAIN_MS - BATTLE_WEAK_REDUCTION_MS - 1);
      }
      // コンボ攻撃が足した分（コンボ攻撃だけを抜いたタイムとの差）は、2回分の 1.0秒まで。
      // 2回以上出た試合では、◆ を使い切っていても、ほぼ全部で 1.0秒ちょうど足している
      const gainOf = (o: MatchOutcome): number => o.battleCpuMs - o.battleNoComboCpuMs;
      expect(Math.max(...outcomes.map(gainOf))).toBeLessThanOrEqual(COMBO_ATTACK_STUN_MS * 2 + 1);
      const twoOrMore = outcomes.filter((outcome) => outcome.attacks >= 2);
      expect(twoOrMore.length).toBeGreaterThan(0);
      const fullGain = twoOrMore.filter((o) => gainOf(o) >= COMBO_ATTACK_STUN_MS * 2 - 1);
      expect(fullGain.length / twoOrMore.length).toBeGreaterThan(0.9);
    }
  });

  it("同じ速さの CPU を相手にしたとき、ミスの少ない人ほど BATTLE RACE で得をする（正確さが勝ち負けに効く）", () => {
    for (const language of LANGUAGES) {
      // 相手の速さをそろえて、ミスの差だけを見る
      const careful = simulateMany(language, { wpm: 45, missRate: 0.02 }, 45, 300);
      const sloppy = simulateMany(language, { wpm: 45, missRate: 0.12 }, 45, 300);
      const carefulGain = winRate(careful, (o) => o.battleCpuMs) - winRate(careful, (o) => o.raceCpuMs);
      const sloppyGain = winRate(sloppy, (o) => o.battleCpuMs) - winRate(sloppy, (o) => o.raceCpuMs);
      expect(carefulGain).toBeGreaterThan(sloppyGain);
      // ミスの少ない人は、コンボ攻撃が1試合に平均1回以上出る
      expect(careful.reduce((sum, o) => sum + o.attacks, 0) / careful.length).toBeGreaterThan(1);
    }
  });

  it("勝ち負けが動くのは、ほぼ互角のときだけ（速さが一番効く）", () => {
    for (const language of LANGUAGES) {
      const player = { wpm: 45, missRate: 0.02 };
      // 互角: 通常レースでは勝てない相手でも、BATTLE RACE なら勝てる試合がそれなりにある
      const even = simulateMany(language, player, 45, 300);
      expect(winRate(even, (o) => o.raceCpuMs)).toBeLessThan(0.05);
      expect(winRate(even, (o) => o.battleCpuMs)).toBeGreaterThan(0.2);
      // 少しだけ速い相手（+5 WPM）: バトルの得だけでは、ほとんどひっくり返らない
      const faster = simulateMany(language, player, 50, 300);
      expect(winRate(faster, (o) => o.battleCpuMs)).toBeLessThan(0.1);
    }
  });
});
