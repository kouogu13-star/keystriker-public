import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、相対パスで読み込む。
// 型だけの import は実行時に消えるので @/ でも動くが、これは実体（クラス）を読み込むため
import { JapaneseEngine } from "../engines/japanese/japaneseEngine";
import { nextTopicIndex, TOPICS, type TopicCategory } from "./topics";

const CATEGORIES: readonly TopicCategory[] = ["it", "jobHunting", "sports", "games", "entertainment"];

/**
 * エンジンが示す「次に押すべきキー」を押し続けて、最後まで打てるか確かめる。
 * start() が通るだけでなく、実際に打ち切れることまで見る。
 * 返り値は、打ち切るまでに押したキーの数（打ち切れなければ null）
 */
function typeThrough(reading: string): number | null {
  const engine = new JapaneseEngine();
  engine.start(reading, reading);
  // 1かなに付き、多くても4打（例: xtsu）で済む。無限ループを防ぐための上限
  const limit = Array.from(reading).length * 4;
  for (let count = 1; count <= limit; count += 1) {
    const key = engine.peekExpectedKey();
    if (key === null) {
      return null;
    }
    const result = engine.handleKey(key);
    if (!result.isCorrect) {
      return null;
    }
    if (result.isFinished) {
      return count;
    }
  }
  return null;
}

describe("TOPICS", () => {
  it("5カテゴリ × 各60個と、ひとこと100個で、合計400個", () => {
    expect(TOPICS).toHaveLength(400);
    expect(TOPICS.filter((topic) => topic.category === "phrase")).toHaveLength(100);
    for (const category of CATEGORIES) {
      expect(TOPICS.filter((topic) => topic.category === category), category).toHaveLength(60);
    }
  });

  it("全部のお題に id がある（空ではない）", () => {
    for (const topic of TOPICS) {
      expect(topic.id.trim(), topic.text).not.toBe("");
    }
  });

  it("400個の id が重複しない", () => {
    const ids = TOPICS.map((topic) => topic.id);
    expect(new Set(ids).size).toBe(400);
  });

  it("id は「カテゴリのキー-2桁の番号（01〜60。ひとことは 01〜100）」の形", () => {
    for (const topic of TOPICS) {
      expect(topic.id, topic.text).toMatch(/^([a-zA-Z]+-(0[1-9]|[1-5][0-9]|60)|phrase-(0[1-9]|[1-9][0-9]|100))$/u);
    }
  });

  it("id の先頭は、そのお題のカテゴリと一致する", () => {
    for (const topic of TOPICS) {
      expect(topic.id.split("-")[0], topic.id).toBe(topic.category);
    }
  });

  it("各カテゴリで、番号が 01〜60 を1つずつ使っている", () => {
    const expected = Array.from({ length: 60 }, (_, index) => String(index + 1).padStart(2, "0"));
    for (const category of CATEGORIES) {
      const numbers = TOPICS.filter((topic) => topic.category === category)
        .map((topic) => topic.id.split("-")[1])
        .sort();
      expect(numbers, category).toEqual(expected);
    }
  });

  it("同じお題が2回入っていない", () => {
    const texts = TOPICS.map((topic) => topic.text);
    expect(new Set(texts).size).toBe(texts.length);
  });

  it("同じ読みのお題が2回入っていない", () => {
    const readings = TOPICS.map((topic) => topic.reading);
    expect(readings.filter((reading, index) => readings.indexOf(reading) !== index)).toEqual([]);
  });

  it("ひとことも、読みは10文字まで（長いと1試合が延び、コンボやガードの難しさが変わる）", () => {
    for (const topic of TOPICS) {
      expect(Array.from(topic.reading).length, topic.text).toBeLessThanOrEqual(10);
    }
  });

  it("読みは、ひらがなと長音（ー）だけ（英字やカタカナが混ざっていない）", () => {
    for (const topic of TOPICS) {
      expect(topic.reading, topic.text).toMatch(/^[ぁ-ゖー]+$/u);
    }
  });

  // お題ごとに1件のテストにして、どのお題でだめだったかが一目でわかるようにする
  it.each(TOPICS.map((topic) => [topic.text, topic.reading] as const))(
    "「%s」（%s）は、日本語エンジンで最後まで打てる",
    (_text, reading) => {
      expect(typeThrough(reading)).not.toBeNull();
    },
  );
});

describe("nextTopicIndex", () => {
  it("次の番号に進む", () => {
    expect(nextTopicIndex(0, 25)).toBe(1);
    expect(nextTopicIndex(23, 25)).toBe(24);
  });

  it("最後まで行ったら、最初に戻る", () => {
    expect(nextTopicIndex(24, 25)).toBe(0);
  });

  it("お題が1個なら、ずっと 0", () => {
    expect(nextTopicIndex(0, 1)).toBe(0);
  });

  it("お題が0個でも落ちない", () => {
    expect(nextTopicIndex(0, 0)).toBe(0);
  });

  it("範囲外の番号が来ても、範囲に収める", () => {
    expect(nextTopicIndex(-1, 25)).toBe(0);
    expect(nextTopicIndex(30, 25)).toBe(6);
  });
});
