import { describe, expect, it } from "vitest";
import { basicStrokeProgress } from "../engines/japanese/basicStrokes";
import { buildMatchCourse, locateKana, MATCH_WORDS, matchSeed, pickMatchItems, seededRandom } from "./match";
import { TOPICS } from "./topics";

describe("seededRandom", () => {
  it("同じ種なら同じ並びの数を出す", () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("0 以上 1 未満の数を出す", () => {
    const random = seededRandom(7);
    for (let i = 0; i < 1000; i += 1) {
      const value = random();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("pickMatchItems", () => {
  it("1試合は10語で、重ならない", () => {
    const picked = pickMatchItems(TOPICS, 1);
    expect(MATCH_WORDS).toBe(10);
    expect(picked).toHaveLength(10);
    expect(new Set(picked.map((topic) => topic.id)).size).toBe(10);
  });

  it("同じ種なら同じ10語（「もう一度」で同じ試合になる）", () => {
    expect(pickMatchItems(TOPICS, 123)).toEqual(pickMatchItems(TOPICS, 123));
  });

  it("種が違えば、たいてい違う10語になる", () => {
    const ids = (seed: number) => pickMatchItems(TOPICS, seed).map((topic) => topic.id).join(",");
    expect(ids(1)).not.toBe(ids(2));
  });

  it("お題が足りなければ、ある分だけ返す。元の配列は変えない", () => {
    const items = ["a", "b", "c"] as const;
    const picked = pickMatchItems(items, 5);
    expect([...picked].sort()).toEqual(["a", "b", "c"]);
    expect(items).toEqual(["a", "b", "c"]);
  });
});

describe("matchSeed（何試合目かから種を決める。TypingGame.tsx が使う）", () => {
  const seedBase = 123_456_789;

  it("100試合続けても、種が重ならない（お題の数 25 で一周しない）", () => {
    // 前は、25 で一周する番号を種に足していたので、26試合目（何試合目か = 25）から1試合目と同じ種に戻っていた
    const seeds = Array.from({ length: 100 }, (_, count) => matchSeed(seedBase, count));
    expect(new Set(seeds).size).toBe(100);
  });

  it("26試合目（何試合目か = 25）の種は、1試合目（0）と違う。10語の並びも違う", () => {
    expect(matchSeed(seedBase, TOPICS.length)).not.toBe(matchSeed(seedBase, 0));
    const first = pickMatchItems(TOPICS, matchSeed(seedBase, 0)).map((topic) => topic.id);
    const twentySixth = pickMatchItems(TOPICS, matchSeed(seedBase, TOPICS.length)).map((topic) => topic.id);
    expect(twentySixth).not.toEqual(first);
  });

  it("同じ何試合目かなら同じ種（「もう一度」で同じ10語になる）", () => {
    expect(matchSeed(seedBase, 7)).toBe(matchSeed(seedBase, 7));
  });

  it("60試合続けても、どの試合も別の10語の並びになる", () => {
    const matches = Array.from({ length: 60 }, (_, count) =>
      pickMatchItems(TOPICS, matchSeed(seedBase, count))
        .map((topic) => topic.id)
        .join(","),
    );
    expect(new Set(matches).size).toBe(60);
  });

  it("マイナスや小数の何試合目かは、0 以上の整数にそろえる", () => {
    expect(matchSeed(seedBase, -3)).toBe(seedBase);
    expect(matchSeed(seedBase, 2.9)).toBe(seedBase + 2);
  });
});

describe("buildMatchCourse", () => {
  it("語ごとの道筋を、試合全体のかなの数につなげる", () => {
    // 「あん」→ [1, 1, 2]、「か」→ [1, 1]（k・a）
    const course = buildMatchCourse([basicStrokeProgress("あん"), basicStrokeProgress("か")]);
    expect(course.strokes).toEqual([1, 1, 2, 2, 3]);
    expect(course.wordStartKana).toEqual([0, 2]);
    expect(course.totalKana).toBe(3);
  });

  it("語の最後の「ん」は、次の語があっても nn の2キーで数える（語ごとに打ち切るため）", () => {
    // 「ぺんぎん」の最後の「ん」と「か」をつなげても、n 1回にはならない
    const course = buildMatchCourse([basicStrokeProgress("ぺんぎん"), basicStrokeProgress("か")]);
    expect(course.strokes).toHaveLength(7 + 2);
  });

  it("語が無ければ空の道筋", () => {
    expect(buildMatchCourse([])).toEqual({ strokes: [], wordStartKana: [], totalKana: 0 });
  });
});

describe("locateKana", () => {
  const course = buildMatchCourse([basicStrokeProgress("あい"), basicStrokeProgress("うえお")]);

  it("1語目の途中", () => {
    expect(locateKana(1, course)).toEqual({ word: 0, kana: 1, finished: false });
  });

  it("語の切れ目では、次の語の 0 かな目", () => {
    expect(locateKana(2, course)).toEqual({ word: 1, kana: 0, finished: false });
  });

  it("2語目の途中", () => {
    expect(locateKana(4, course)).toEqual({ word: 1, kana: 2, finished: false });
  });

  it("全部打ち切ったら、最後の語のまま finished", () => {
    expect(locateKana(5, course)).toEqual({ word: 1, kana: 3, finished: true });
    expect(locateKana(99, course)).toEqual({ word: 1, kana: 3, finished: true });
  });

  it("マイナスや小数が来ても壊れない", () => {
    expect(locateKana(-3, course)).toEqual({ word: 0, kana: 0, finished: false });
    expect(locateKana(1.7, course)).toEqual({ word: 0, kana: 1, finished: false });
  });
});
