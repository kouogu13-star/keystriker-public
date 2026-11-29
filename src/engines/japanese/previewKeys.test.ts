import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { TOPICS } from "../../lib/topics";
import { JapaneseEngine } from "./japaneseEngine";

// 画面に出すローマ字（previewKeys、2026-11-29）。表示と判定がずれないことを確かめる
function started(reading: string): JapaneseEngine {
  const engine = new JapaneseEngine();
  engine.start(reading, reading);
  return engine;
}

describe("JapaneseEngine.previewKeys", () => {
  it("打つ前は、基本の打ち方で最後まで出る", () => {
    expect(started("げーむ").previewKeys()).toBe("ge-mu");
    expect(started("かんこ").previewKeys()).toBe("kanko");
  });

  it("先頭は、いつも次に押すべきキー（peekExpectedKey）と同じ", () => {
    const engine = started("じっきょう");
    expect(engine.previewKeys().charAt(0)).toBe(engine.peekExpectedKey());
  });

  it("「っ」は次の子音を重ねる形で出る", () => {
    const keys = started("じっきょう").previewKeys();
    expect(keys).toMatch(/kk/u);
  });

  it("打った分に合わせて変わる（shi で打ち始めたら、残りは i から）", () => {
    const engine = started("しあい");
    engine.handleKey("s");
    engine.handleKey("h");
    expect(engine.previewKeys()).toBe("iai");
  });

  it("ミスしても状態は変わらないので、出るローマ字も変わらない", () => {
    const engine = started("げーむ");
    engine.handleKey("g");
    const before = engine.previewKeys();
    expect(engine.handleKey("q").isCorrect).toBe(false);
    expect(engine.previewKeys()).toBe(before);
  });

  it("打ち切ったら空", () => {
    const engine = started("あ");
    engine.handleKey("a");
    expect(engine.previewKeys()).toBe("");
  });

  // 全部のお題で、出たローマ字のとおりに打つと、1文字ずつ減りながら、ちょうど最後まで打ち切れる
  it.each(TOPICS.map((topic) => [topic.text, topic.reading] as const))(
    "「%s」（%s）は、出たローマ字のとおりに打てば最後まで打てる",
    (_text, reading) => {
      const engine = started(reading);
      let rest = engine.previewKeys();
      expect(rest.length).toBeGreaterThan(0);
      while (rest.length > 0) {
        const key = rest.charAt(0);
        expect(engine.peekExpectedKey()).toBe(key);
        const result = engine.handleKey(key);
        expect(result.isCorrect).toBe(true);
        const next = engine.previewKeys();
        if (result.isFinished) {
          expect(rest.length).toBe(1);
          expect(next).toBe("");
        } else {
          expect(next).toBe(rest.slice(1));
        }
        rest = next;
      }
      expect(engine.isFinished()).toBe(true);
    },
  );
});
