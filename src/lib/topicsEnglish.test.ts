import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { EnglishEngine } from "../engines/english/englishEngine";
import { TOPICS, TOPICS_EN, topicsFor, type TopicCategory } from "./topics";

const CATEGORIES: readonly TopicCategory[] = ["it", "jobHunting", "sports", "games", "entertainment"];

describe("TOPICS_EN（英語のお題）", () => {
  it("5カテゴリ × 各20個で、合計100個。日本語のお題と同じ数（gameFlow がお題の数を1つだけ持つため）", () => {
    expect(TOPICS_EN).toHaveLength(100);
    expect(TOPICS_EN).toHaveLength(TOPICS.length);
    for (const category of CATEGORIES) {
      expect(TOPICS_EN.filter((topic) => topic.category === category), category).toHaveLength(20);
    }
  });

  it("同じ英語のお題が2回入っていない", () => {
    const readings = TOPICS_EN.map((topic) => topic.reading.toLowerCase());
    expect(new Set(readings).size).toBe(readings.length);
  });

  it("id は「en-カテゴリ-2桁の番号」で、重ならず、日本語のお題の id とも重ならない", () => {
    const ids = TOPICS_EN.map((topic) => topic.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const topic of TOPICS_EN) {
      expect(topic.id).toMatch(new RegExp(`^en-${topic.category}-\\d{2}$`));
    }
    const jaIds = new Set(TOPICS.map((topic) => topic.id));
    expect(ids.some((id) => jaIds.has(id))).toBe(false);
  });

  it("どのお題も、英語エンジンで最後まで打てる（次に押す文字を押し続ける）", () => {
    for (const topic of TOPICS_EN) {
      const engine = new EnglishEngine();
      engine.start(topic.text, topic.reading);
      let guard = 0;
      while (!engine.isFinished() && guard < 100) {
        const key = engine.peekExpectedKey();
        expect(key, topic.id).not.toBeNull();
        expect(engine.handleKey(key ?? "").isCorrect, topic.id).toBe(true);
        guard += 1;
      }
      expect(engine.isFinished(), topic.id).toBe(true);
    }
  });

  it("1〜3語で、前後と続けての空白が無い（空白の打ち方で迷わないように）", () => {
    for (const topic of TOPICS_EN) {
      expect(topic.reading, topic.id).toBe(topic.reading.trim());
      expect(topic.reading, topic.id).not.toMatch(/ {2}/);
      expect(topic.reading.split(" ").length, topic.id).toBeLessThanOrEqual(3);
    }
  });

  it("見出し（text）は日本語の意味で、打つ英語（reading）とは違う", () => {
    for (const topic of TOPICS_EN) {
      expect(topic.text, topic.id).not.toBe(topic.reading);
    }
  });

  it("言語からお題を引ける", () => {
    expect(topicsFor("ja")).toBe(TOPICS);
    expect(topicsFor("en")).toBe(TOPICS_EN);
  });
});
