import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { weakHitsOnKey, weakKanaIndexes } from "./weakPoints";

describe("weakKanaIndexes", () => {
  it("苦手キーを基本の打ち方に含むかなが弱点（かな: k・a / n・a。苦手 n → 2文字目）", () => {
    expect([...weakKanaIndexes("かな", ["n"])]).toEqual([1]);
  });

  it("両方のかなに含まれていれば、両方とも弱点（a は「か」「な」の両方）", () => {
    expect([...weakKanaIndexes("かな", ["a"])]).toEqual([0, 1]);
  });

  it("苦手キーが無ければ、弱点は無い", () => {
    expect(weakKanaIndexes("かな", []).size).toBe(0);
  });

  it("どのかなにも含まれなければ、弱点は無い", () => {
    expect(weakKanaIndexes("かな", ["z"]).size).toBe(0);
  });

  it("苦手キーが複数なら、どれかを含むかなが弱点", () => {
    // ぷろぐらみんぐ: pu ro gu ra mi n gu。苦手 p と m → 「ぷ」と「み」
    expect([...weakKanaIndexes("ぷろぐらみんぐ", ["p", "m"])]).toEqual([0, 4]);
  });
});

describe("weakHitsOnKey", () => {
  const weak = new Set([1, 3]);

  it("弱点のかなをミスなしで打ち終えたら、その位置", () => {
    expect(weakHitsOnKey(1, 2, weak, new Set())).toEqual([1]);
  });

  it("弱点でないかなを打ち終えても、何も起きない", () => {
    expect(weakHitsOnKey(0, 1, weak, new Set())).toEqual([]);
  });

  it("弱点のかなでも、そのかなで1回でもミスしていたら数えない", () => {
    expect(weakHitsOnKey(1, 2, weak, new Set([1]))).toEqual([]);
  });

  it("かなを打ち終えていないキー（途中のキー）では、何も起きない", () => {
    expect(weakHitsOnKey(1, 1, weak, new Set())).toEqual([]);
  });

  it("1キーで2かな以上打ち終えたら、間の弱点を全部見る", () => {
    expect(weakHitsOnKey(0, 4, weak, new Set([3]))).toEqual([1]);
    expect(weakHitsOnKey(0, 4, weak, new Set())).toEqual([1, 3]);
  });
});
