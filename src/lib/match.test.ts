import { describe, expect, it } from "vitest";
import { basicStrokeProgress } from "../engines/japanese/basicStrokes";
import { englishKit, japaneseKit } from "./languageKit";
import {
  buildMatchCourse,
  locateKana,
  MATCH_WORDS,
  matchSeed,
  pickMatchItems,
  pickPracticeItems,
  recentTopicIds,
  seededRandom,
  PHRASES_PER_MATCH,
  WORDS_PER_WEAK_KEY,
} from "./match";
import { TOPICS, TOPICS_EN } from "./topics";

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

describe("pickPracticeItems（練習になる10語）", () => {
  const keysOf = (topic: { readonly reading: string }) => japaneseKit.typedKeys(topic.reading);
  const count = (words: readonly { readonly reading: string }[], key: string) => words.filter((word) => keysOf(word).has(key)).length;

  it.each(["z", "f", "w", "zfp", "fwj", "-zc", "eka"])("苦手キー %s が、どれも2語以上に入る", (keys) => {
    const weakKeys = Array.from(keys);
    for (let seed = 0; seed < 200; seed += 1) {
      const words = pickPracticeItems(TOPICS, seed, { practiceKeys: weakKeys, avoidIds: [] }, keysOf);
      expect(new Set(words.map((word) => word.id)).size).toBe(MATCH_WORDS);
      for (const key of weakKeys) {
        expect(count(words, key), `${key} seed ${seed}`).toBeGreaterThanOrEqual(WORDS_PER_WEAK_KEY);
      }
    }
  });

  it("お題のどこにも無いキーが苦手でも、ふつうに10語を選ぶ", () => {
    expect(pickPracticeItems(TOPICS, 1, { practiceKeys: [" ", "q"], avoidIds: [] }, keysOf)).toHaveLength(MATCH_WORDS);
  });

  it("同じ種と同じ手がかりなら、同じ10語", () => {
    const hints = { practiceKeys: ["z"], avoidIds: ["it-01"] };
    expect(pickPracticeItems(TOPICS, 5, hints, keysOf)).toEqual(pickPracticeItems(TOPICS, 5, hints, keysOf));
  });

  it("直前の試合の語を避ける。避けると足りないときは避けない", () => {
    const before = pickPracticeItems(TOPICS, 1, { practiceKeys: [], avoidIds: [] }, keysOf).map((word) => word.id);
    for (let seed = 0; seed < 100; seed += 1) {
      const words = pickPracticeItems(TOPICS, seed, { practiceKeys: ["f"], avoidIds: before }, keysOf);
      expect(words.some((word) => before.includes(word.id))).toBe(false);
    }
    const few = TOPICS.slice(0, 12);
    expect(pickPracticeItems(few, 1, { practiceKeys: [], avoidIds: few.slice(0, 10).map((word) => word.id) }, keysOf)).toHaveLength(MATCH_WORDS);
  });
});

describe("ひとことと、続けて遊んだときの語", () => {
  const playMany = (items: typeof TOPICS, keysOf: (topic: { readonly reading: string }) => ReadonlySet<string>, practiceKeys: string[], matches: number) => {
    const history: string[] = [];
    return Array.from({ length: matches }, (_, index) => {
      const words = pickPracticeItems(items, index * 991, { practiceKeys, avoidIds: recentTopicIds(history) }, keysOf);
      history.push(words.map((word) => word.id).join(","));
      return words;
    });
  };
  const jaKeys = (topic: { readonly reading: string }) => japaneseKit.typedKeys(topic.reading);
  const enKeys = (topic: { readonly reading: string }) => englishKit.typedKeys(topic.reading);

  it.each([[[]], [["z", "f", "w"]], [["i", "u", "k"]]])("苦手キーが %s でも、ひとことはどの試合にも3つ", (keys: string[]) => {
    for (const words of playMany(TOPICS, jaKeys, keys, 60)) {
      expect(words).toHaveLength(MATCH_WORDS);
      expect(words.filter((word) => word.category === "phrase")).toHaveLength(PHRASES_PER_MATCH);
      for (const key of keys) {
        expect(words.filter((word) => jaKeys(word).has(key)).length).toBeGreaterThanOrEqual(WORDS_PER_WEAK_KEY);
      }
    }
  });

  it("苦手キーが無ければ、10試合続けても同じ語は出ない", () => {
    const ids = playMany(TOPICS, jaKeys, [], 10).flat().map((word) => word.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("苦手キーがあっても、お題が100個の英語でも、直前2試合の語は出ない", () => {
    for (const played of [playMany(TOPICS, jaKeys, ["z", "f", "w"], 60), playMany(TOPICS_EN, enKeys, ["w", "g"], 60)]) {
      played.forEach((words, index) => {
        const before = new Set(played.slice(Math.max(0, index - 2), index).flat().map((word) => word.id));
        expect(words.filter((word) => before.has(word.id))).toEqual([]);
      });
    }
  });
});

describe("recentTopicIds", () => {
  it("新しい方から2試合ぶん。「もう一度」の同じ10語は1試合と数える", () => {
    expect(recentTopicIds(["a,b", "c,d", "e,f", "e,f"], 2)).toEqual(["e", "f", "c", "d"]);
    expect(recentTopicIds([])).toEqual([]);
  });
});
