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

describe("weakKanaIndexes（別の打ち方の苦手キー。2026-11-13）", () => {
  it("苦手キー h は、shi で打つ「し」にも付く（前は基本の打ち方 si に h が無いので付かなかった）", () => {
    expect([...weakKanaIndexes("しか", ["h"])]).toEqual([0]);
  });

  it("苦手キー h は、は行（基本の打ち方）と し（別の打ち方）の両方に付く", () => {
    expect([...weakKanaIndexes("はし", ["h"])].sort()).toEqual([0, 1]);
  });

  it("苦手キー c は、chi で打つ「ち」に付く（前はどのお題にも付かなかった）", () => {
    expect([...weakKanaIndexes("ちか", ["c"])]).toEqual([0]);
  });

  it("苦手キー j は「じ」、f は「ふ」、s は tsu で打つ「つ」に付く", () => {
    expect([...weakKanaIndexes("じかん", ["j"])]).toEqual([0]);
    expect([...weakKanaIndexes("ふね", ["f"])]).toEqual([0]);
    expect([...weakKanaIndexes("つき", ["s"])]).toEqual([0]);
  });

  it("拗音の組（しゃ）は、組の1文字目に付け、小さいかなには付けない", () => {
    // しゃしん = しゃ・し・ん。苦手 h → しゃ（sha）の し と、し（shi）
    expect([...weakKanaIndexes("しゃしん", ["h"])].sort()).toEqual([0, 2]);
  });

  it("「っ」と「ん」は、別の打ち方（xtu・xn など）を見ない", () => {
    // かった: ka・tta。っ の別の打ち方 xtu・ltu に u・x・l があるが、印は付けない
    expect(weakKanaIndexes("かった", ["u"]).size).toBe(0);
    expect(weakKanaIndexes("かった", ["x"]).size).toBe(0);
    // ほん: ho・nn。ん の別の打ち方 xn に x があるが、印は付けない
    expect(weakKanaIndexes("ほん", ["x"]).size).toBe(0);
  });

  it("「っ」も、基本の打ち方の重ね打ちの子音（t）では、前どおり付く", () => {
    expect([...weakKanaIndexes("かった", ["t"])].sort()).toEqual([1, 2]);
  });

  it("別の打ち方が無いかな（か）は、前と変わらない（苦手 c でも か には付かない）", () => {
    expect(weakKanaIndexes("かか", ["c"]).size).toBe(0);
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
