import { describe, expect, it } from "vitest";
import { basicStrokeProgress } from "../engines/japanese/basicStrokes";
import { buildMatchCourse, locateKana, MATCH_WORDS, pickMatchItems, seededRandom } from "./match";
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

describe("試合ごとの10語（何試合目かを種に足して選ぶ。TypingGame.tsx）", () => {
  it("30試合続けても、どの試合も別の10語の並びになる（お題の数 25 で一周しない）", () => {
    // 前は、25 で一周する番号を種に足していたので、26試合目から1試合目と同じ並びに戻っていた
    const seedBase = 123_456_789;
    const matches = Array.from({ length: 30 }, (_, count) =>
      pickMatchItems(TOPICS, seedBase + count)
        .map((topic) => topic.id)
        .join(","),
    );
    expect(new Set(matches).size).toBe(30);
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
