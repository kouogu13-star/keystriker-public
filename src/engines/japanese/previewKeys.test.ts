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

  it("ヘボン式を優先すると、shi・tsu・ju・sho・chi の形で見せる（判定は変わらない）", () => {
    const hepburn = (reading: string): JapaneseEngine => {
      const engine = new JapaneseEngine({ preferHepburn: true });
      engine.start(reading, reading);
      return engine;
    };
    expect(hepburn("じゅんけっしょう").previewKeys()).toBe("junkesshou");
    expect(hepburn("ぎゃくしつもん").previewKeys()).toBe("gyakushitsumonn");
    // 「っち」は、ヘボン式でよく見る tchi の形（cchi でも判定は通る）
    expect(hepburn("しっち").previewKeys()).toBe("shitchi");
    expect(hepburn("まっちゃ").previewKeys()).toBe("matcha");
    const doubled = hepburn("まっちゃ");
    for (const key of "macc") {
      expect(doubled.handleKey(key).isCorrect).toBe(true);
    }
    expect(hepburn("ふじ").peekExpectedKey()).toBe("f");
    // si で打っても通り、打った分に合わせて表示が変わる
    const engine = hepburn("しあい");
    expect(engine.handleKey("s").isCorrect).toBe(true);
    expect(engine.previewKeys()).toBe("hiai");
    expect(engine.handleKey("i").isCorrect).toBe(true);
    expect(engine.previewKeys()).toBe("ai");
  });

  // 全部のお題で、出たローマ字のとおりに打つと、1文字ずつ減りながら、ちょうど最後まで打ち切れる（基本の形・ヘボン式の両方）
  it.each(
    TOPICS.flatMap((topic) => [
      [topic.text, topic.reading, false] as const,
      [topic.text, topic.reading, true] as const,
    ]),
  )(
    "「%s」（%s）は、出たローマ字のとおりに打てば最後まで打てる（ヘボン式優先: %s）",
    (_text, reading, preferHepburn) => {
      const engine = new JapaneseEngine({ preferHepburn });
      engine.start(reading, reading);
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
