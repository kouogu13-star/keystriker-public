// 日本語エンジンの「どんなお題でも成り立つはずの決まり」を、たくさんの打ち方で確かめる（2026-11-11）。
// japaneseEngine.test.ts は「このお題をこう打ったらこうなる」を1つずつ見ている。
// ここでは、25個のお題と、「ん」「っ」・拗音の入った読みを、基本の打ち方とランダムな打ち方で最後まで打ち、
// 途中のどの時点でも決まりが崩れないことを見る（1つずつの例では拾えない組み合わせを拾うため）。

import { describe, expect, it } from "vitest";
import { HEAVY_TEST_TIMEOUT_MS } from "../../lib/testTimeouts";
import { seededRandom } from "../../lib/match";
import { TOPICS } from "../../lib/topics";
import { JapaneseEngine } from "./japaneseEngine";

/** 判定に回りうるキー（英字、長音・句読点のキー、スペース、数字） */
const KEYS: readonly string[] = [..."abcdefghijklmnopqrstuvwxyz", "-", ",", ".", " ", "1"];

/** お題に少ない形（「ん」の後の母音・な行・や行、「っ」の連続や語末、拗音）を足す */
const EXTRA_READINGS: readonly string[] = [
  "かんこ",
  "あんない",
  "ほんや",
  "きんえん",
  "しんぶんし",
  "こんにちは",
  "きっぷ",
  "まっちゃ",
  "いっち",
  "がっこう",
  "にっぽん",
  "ちょっと",
  "あっ",
  "しゃしん",
  "ぎゅうにゅう",
  "じゃんけん",
];

const READINGS: readonly string[] = [...TOPICS.map((topic) => topic.reading), ...EXTRA_READINGS];

/** 読みをセットして、keys を順に打った後のエンジン（同じところまで打ち直した、別のエンジンを作る） */
function engineAfter(reading: string, keys: readonly string[]): JapaneseEngine {
  const engine = new JapaneseEngine();
  engine.start(reading, reading);
  for (const key of keys) {
    engine.handleKey(key);
  }
  return engine;
}

/** 比べるための、エンジンの見える状態の写し */
function look(engine: JapaneseEngine): string {
  const progress = engine.getProgress();
  return JSON.stringify({
    completedKana: progress.completedKana,
    totalKana: progress.totalKana,
    typed: progress.typedInCurrentKana,
    next: engine.peekExpectedKey(),
    finished: engine.isFinished(),
  });
}

/** 基本の打ち方（次に押すべきキーを押し続ける）で、最後まで打ったときのキーの並び */
function basicKeys(reading: string): string[] {
  const engine = new JapaneseEngine();
  engine.start(reading, reading);
  const keys: string[] = [];
  const limit = Array.from(reading).length * 4;
  while (!engine.isFinished() && keys.length < limit) {
    const key = engine.peekExpectedKey();
    if (key === null) {
      break;
    }
    engine.handleKey(key);
    keys.push(key);
  }
  return keys;
}

// 試合やキーをたくさん回すので、PCが一時的に遅いと 5秒の決まりの時間を超えることがある（2026-12-20 に、
// 答えは正しいまま時間切れだけで落ちた）。中身は変えず、このまとまりだけ時間の上限を延ばす
describe("日本語エンジンの決まり（どのお題・どの時点でも）", { timeout: HEAVY_TEST_TIMEOUT_MS }, () => {
  it.each(READINGS)("「%s」: 次に押すべきキーは、いつも受け付けられる。基本の打ち方で最後まで打てる", (reading) => {
    const engine = new JapaneseEngine();
    engine.start(reading, reading);
    const limit = Array.from(reading).length * 4;
    let count = 0;
    while (!engine.isFinished()) {
      const key = engine.peekExpectedKey();
      expect(key, `${count} キー打った後`).not.toBeNull();
      expect(engine.handleKey(key ?? "").isCorrect, `${count} キー打った後の ${key}`).toBe(true);
      count += 1;
      expect(count).toBeLessThanOrEqual(limit);
    }
    const progress = engine.getProgress();
    expect(progress.completedKana).toBe(progress.totalKana);
    expect(progress.totalKana).toBe(Array.from(reading).length);
  });

  it.each(READINGS)("「%s」: 間違ったキーは、状態を何も変えない（打ち直せる）", (reading) => {
    const keys = basicKeys(reading);
    for (let step = 0; step < keys.length; step += 1) {
      const prefix = keys.slice(0, step);
      const before = look(engineAfter(reading, prefix));
      for (const key of KEYS) {
        const engine = engineAfter(reading, prefix);
        const result = engine.handleKey(key);
        if (result.isCorrect) {
          continue;
        }
        // ミスのキーは、打ち切りにもならず、進み具合も次のキーも変えない
        expect(result.isFinished).toBe(false);
        expect(look(engine), `${prefix.join("")} の後の ${key}`).toBe(before);
        // その後も、もとの「次に押すべきキー」で進める
        const expected = engine.peekExpectedKey();
        expect(engine.handleKey(expected ?? "").isCorrect).toBe(true);
      }
    }
  });

  it.each(READINGS)("「%s」: どの時点でも、受け付けるキーが1つ以上あり、次に押すべきキーはその中にある", (reading) => {
    const keys = basicKeys(reading);
    for (let step = 0; step < keys.length; step += 1) {
      const prefix = keys.slice(0, step);
      const accepted = KEYS.filter((key) => engineAfter(reading, prefix).handleKey(key).isCorrect);
      expect(accepted.length, `${prefix.join("")} の後`).toBeGreaterThan(0);
      expect(accepted).toContain(engineAfter(reading, prefix).peekExpectedKey());
    }
  });

  it.each(READINGS)("「%s」: 大文字で打っても、小文字と同じに進む（CapsLock や Shift を押したまま）", (reading) => {
    const keys = basicKeys(reading);
    const engine = new JapaneseEngine();
    engine.start(reading, reading);
    for (const key of keys) {
      expect(engine.handleKey(key.toUpperCase()).isCorrect, key).toBe(true);
    }
    expect(engine.isFinished()).toBe(true);
  });

  it.each(READINGS)("「%s」: 受け付けるキーをランダムに選んで打っても、進み具合は戻らず、必ず打ち切れる", (reading) => {
    const totalKana = Array.from(reading).length;
    // 1かなに付き、多くても4打（xtsu など）
    const limit = totalKana * 4;
    const random = seededRandom(totalKana * 1000 + (reading.codePointAt(0) ?? 0));
    for (let walk = 0; walk < 20; walk += 1) {
      const typed: string[] = [];
      let engine = engineAfter(reading, typed);
      let previousKana = 0;
      while (!engine.isFinished()) {
        const accepted = KEYS.filter((key) => engineAfter(reading, typed).handleKey(key).isCorrect);
        expect(accepted.length, `${typed.join("")} の後`).toBeGreaterThan(0);
        const key = accepted[Math.floor(random() * accepted.length)] ?? "";
        const result = engine.handleKey(key);
        typed.push(key);
        expect(result.isCorrect).toBe(true);
        const progress = engine.getProgress();
        // 打ち切ったかなの数は、減らないし、お題のかなの数を超えない
        expect(progress.completedKana, typed.join("")).toBeGreaterThanOrEqual(previousKana);
        expect(progress.completedKana).toBeLessThanOrEqual(totalKana);
        // 打ち切ったと言うのは、全部のかなを打ち切ったときだけ
        expect(result.isFinished).toBe(engine.isFinished());
        if (!result.isFinished) {
          expect(progress.completedKana, typed.join("")).toBeLessThan(totalKana);
        }
        previousKana = progress.completedKana;
        expect(typed.length, typed.join("")).toBeLessThanOrEqual(limit);
      }
      expect(engine.getProgress().completedKana).toBe(totalKana);
      // 打ち切った後のキーは無視する（ミスにも、進みにもならない）
      expect(engine.peekExpectedKey()).toBeNull();
      expect(engine.handleKey("a")).toEqual({ isCorrect: false, isFinished: true });
      engine = engineAfter(reading, typed);
      expect(engine.isFinished(), `${typed.join("")} を打ち直した`).toBe(true);
    }
  });
});
