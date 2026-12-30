import { describe, expect, it } from "vitest";
import { battleStep, startBattle, wordsToNextAttack, type BattleState } from "./battleRace";
import { COMBO_MARK, comboSentence, comboVisibleText, comboWordState } from "./comboView";
import { getMessages } from "./messages";

const m = getMessages();
const MISS = (wordIndex: number) => ({ wordIndex, isCorrect: false, wordFinished: false });
const FINISH = (wordIndex: number) => ({ wordIndex, isCorrect: true, wordFinished: true });

function twoCleanWords(): BattleState {
  return [0, 1].reduce((state, wordIndex) => battleStep(state, FINISH(wordIndex)).state, startBattle(null));
}

describe("コンボの文", () => {
  it("1語の間にミスを重ねても、文は変わらない（ミス 0・1・2 回で同じ）", () => {
    const start = twoCleanWords();
    const one = battleStep(start, MISS(2)).state;
    const two = battleStep(one, MISS(2)).state;
    const sentences = [start, one, two].map((state) => comboSentence(state, m));
    expect(sentences).toEqual([m.comboToAttack("1"), m.comboToAttack("1"), m.comboToAttack("1")]);
    expect(sentences.join("")).not.toMatch(/もうミスできない|数えない/);
  });

  it("語を打ち切ると文が変わる（ミスで外れた語のあとは、あと 3 語）", () => {
    const two = battleStep(battleStep(twoCleanWords(), MISS(2)).state, MISS(2)).state;
    expect(comboSentence(battleStep(two, FINISH(2)).state, m)).toBe(m.comboToAttack("3"));
  });

  it("ミス1回までで打ち切ったときも、次の語から文が変わる（あと 1 語 → あと 3 語）", () => {
    const one = battleStep(twoCleanWords(), MISS(2)).state;
    expect(comboSentence(battleStep(one, FINISH(2)).state, m)).toBe(m.comboToAttack("3"));
  });
});

describe("1語の中のミスの印", () => {
  it("ミス 0 回は印なし、1 回は !、2 回は ×", () => {
    const start = twoCleanWords();
    const one = battleStep(start, MISS(2)).state;
    const two = battleStep(one, MISS(2)).state;
    expect([start, one, two].map((state) => comboWordState(state))).toEqual(["ok", "lastChance", "broken"]);
    // 目に見える文は、ミスのたびに残りの許容を伝える。読み上げの文（comboSentence）は変わらない
    expect([start, one, two].map((state) => comboVisibleText(state, m))).toEqual([
      comboSentence(start, m),
      m.comboLastChance(String(wordsToNextAttack(start.wordStartCombo))),
      m.comboBroken,
    ]);
    expect([COMBO_MARK.ok, COMBO_MARK.lastChance, COMBO_MARK.broken]).toEqual(["", "!", "×"]);
  });

  it("次の語では、印はまっさらに戻る", () => {
    const two = battleStep(battleStep(twoCleanWords(), MISS(2)).state, MISS(2)).state;
    expect(comboWordState(battleStep(two, FINISH(2)).state)).toBe("ok");
  });
});
