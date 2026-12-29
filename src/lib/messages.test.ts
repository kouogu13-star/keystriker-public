import { describe, expect, it } from "vitest";
import { categoryName, cpuSpeedName, describeKey, getMessages, type Messages } from "./messages";

describe("describeKey", () => {
  it("スペースは名前に置きかえ、ほかのキーはそのまま", () => {
    const m = getMessages("ja");
    expect(describeKey(" ", m)).toBe("スペース");
    expect(describeKey("k", m)).toBe("k");
  });
});

describe("getMessages", () => {
  it("言語を指定しないときは、日本語の辞書を返す", () => {
    expect(getMessages()).toBe(getMessages("ja"));
    expect(getMessages().done).toBe("完了！");
  });

  it("引数を取る文言は、値を埋め込んだ文を返す", () => {
    const m = getMessages("ja");
    expect(m.keyCorrect("a")).toBe("OK（a）");
    expect(m.keyMiss("x")).toBe("✕ ミス（x は違うよ）");
    expect(m.typingInProgress("k")).toBe("（打ちかけ: k）");
    expect(m.topicUnusable("空の読み")).toBe("このお題は使えない: 空の読み");
  });

  it("どの文言も空ではない（訳し忘れで空文字が入るのを防ぐ）", () => {
    const m: Messages = getMessages("ja");
    // Object.entries は値の型を any にしてしまうので、辞書の値の型を明示する
    const entries = Object.entries(m) as [string, Messages[keyof Messages]][];
    for (const [key, value] of entries) {
      // 関数の文言は、仮の値を入れて試す
      const text: string = typeof value === "function" ? value("x", "x", "x") : value;
      expect(text.trim(), key).not.toBe("");
    }
  });
});

describe("cpuSpeedName", () => {
  it("速さの種類ごとの名前", () => {
    const m = getMessages("ja");
    expect(cpuSpeedName("slow", m)).toBe("ゆっくり");
    expect(cpuSpeedName("normal", m)).toBe("ふつう");
    expect(cpuSpeedName("fast", m)).toBe("はやい");
  });
});

describe("成長する CPU の文言", () => {
  it("いまの速さと、あと何回で始まるか", () => {
    const m = getMessages("ja");
    expect(m.growingNow("38")).toBe("いま 38 WPM");
    // カードに収まるよう短くした（2026-11-01）。それまでの速さは、カードの説明と「ふつう」の動きで伝わる
    expect(m.growingRemaining("2")).toBe("あと 2 回で強さが決まる");
  });
});

describe("categoryName", () => {
  it("カテゴリごとの名前（盤面の札）", () => {
    const m = getMessages("ja");
    expect(categoryName("it", m)).toBe("IT用語");
    expect(categoryName("jobHunting", m)).toBe("就活");
    expect(categoryName("entertainment", m)).toBe("娯楽");
    expect(categoryName("phrase", m)).toBe("ひとこと");
  });

  // 1試合（10語）の何語目か（2026-11-01 から。前は25問の何問目かを ROUND で出していた）
  it("試合の何語目かは WORD の形", () => {
    expect(getMessages("ja").topicCounter("03 / 10")).toBe("WORD 03 / 10");
  });
});
