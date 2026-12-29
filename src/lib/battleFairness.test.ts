import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { battleStep, cpuRushFrom, effectScale, matchStuns, pickGuardWord, startBattle } from "./battleRace";
import { cpuFinishMs, type RushInterval } from "./cpuRival";
import { kitFor } from "./languageKit";
import { pickMatchItems, seededRandom } from "./match";
import { HEAVY_TEST_TIMEOUT_MS } from "./testTimeouts";
import { topicsFor } from "./topics";

// 自分と同じ速さに育った CPU に、BATTLE RACE で勝てる割合が、打つ速さで大きく変わらないこと（2026-12-29）。
// 人の打ち方は単純な形にする: 速さは試合ごとに ±10% ぶれ、2.5% のキーでミスして1打ぶん失う。
// CPU の速さは、その人がミスも含めて出すふだんの速さ。本物の人で測った割合ではないので、速さどうしの比べだけに使う

const MATCHES = 600;
const MISS_RATE = 0.025;
const REACTION_MS = 400;

function winRateAt(wpm: number, scaled: boolean): number {
  const cpu = { wpm: wpm / (1 + 2 * MISS_RATE), reactionMs: REACTION_MS };
  const scale = scaled ? effectScale(cpu.wpm) : 1;
  let wins = 0;
  for (let index = 0; index < MATCHES; index += 1) {
    const random = seededRandom(1000 + index * 7919);
    const words = pickMatchItems(topicsFor("ja"), index).map((topic) => kitFor("ja").strokeProgress(topic.reading).length);
    const total = words.reduce((sum, keys) => sum + keys, 0);
    const keyMs = 12_000 / (wpm * (0.9 + random() * 0.2));
    let state = startBattle(pickGuardWord(words.length, random));
    const attacks: number[] = [];
    let rushes: RushInterval[] = [];
    let now = REACTION_MS - keyMs;
    words.forEach((keys, wordIndex) => {
      for (let key = 0; key < keys; key += 1) {
        if (random() < MISS_RATE) {
          now += keyMs * 2;
          const step = battleStep(state, { wordIndex, isCorrect: false, wordFinished: false });
          state = step.state;
          if (step.guardFailed) {
            rushes = [cpuRushFrom(now, scale)];
          }
        }
        now += keyMs;
        const step = battleStep(state, { wordIndex, isCorrect: true, wordFinished: key === keys - 1 });
        state = step.state;
        if (step.attack) {
          attacks.push(now);
        }
      }
    });
    if (now < cpuFinishMs(cpu, total, matchStuns("battle", [], attacks, scale), rushes)) {
      wins += 1;
    }
  }
  return wins / MATCHES;
}

describe("成長する CPU に勝てる割合は、打つ速さで変わらない", { timeout: HEAVY_TEST_TIMEOUT_MS }, () => {
  const WPMS = [18, 30, 45, 65, 85, 120];

  it("いちばん高い速さと低い速さの差は、5ポイント以内", () => {
    const rates = WPMS.map((wpm) => winRateAt(wpm, true));
    if (process.env.SHOW_RATES) console.log(WPMS, rates, WPMS.map((wpm) => winRateAt(wpm, false)));
    expect(Math.max(...rates) - Math.min(...rates)).toBeLessThanOrEqual(0.05);
    // 互角の相手なので、五分より少し勝てるくらい
    for (const rate of rates) {
      expect(rate).toBeGreaterThan(0.45);
      expect(rate).toBeLessThan(0.75);
    }
  });

  it("効き目を同じ秒数に戻すと、速い人ほど勝ちやすくなる（伸び縮みさせる理由）", () => {
    expect(winRateAt(85, false) - winRateAt(18, false)).toBeGreaterThan(0.1);
  });
});
