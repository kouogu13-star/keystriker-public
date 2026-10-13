import { describe, expect, it } from "vitest";
import { SUPPORTED_COMBOS, SUPPORTED_KANA, getComboCandidates, getRomajiCandidates } from "./romajiTable";

/** 候補に使ってよい文字: 半角の英小文字と、長音・読点・句点のための記号 */
const ALLOWED_CANDIDATE = /^[a-z,.-]+$/;

/** どの候補同士も前方一致しない、かつ重複しないことを確かめる */
function expectNoPrefixConflict(label: string, candidates: readonly string[]): void {
  expect(new Set(candidates).size, `${label}: 候補が重複している`).toBe(candidates.length);
  for (const a of candidates) {
    for (const b of candidates) {
      if (a === b) continue;
      expect(b.startsWith(a), `${label}: "${a}" が "${b}" の前方一致になっている`).toBe(false);
    }
  }
}

describe("ローマ字テーブル（1文字）", () => {
  it("基本の五十音がすべて入っている", () => {
    const gojuon = [
      ..."あいうえお",
      ..."かきくけこ",
      ..."さしすせそ",
      ..."たちつてと",
      ..."なにぬねの",
      ..."はひふへほ",
      ..."まみむめも",
      ..."やゆよ",
      ..."らりるれろ",
      ..."わを",
    ];
    for (const kana of gojuon) {
      expect(getRomajiCandidates(kana), `「${kana}」が無い`).toBeDefined();
    }
  });

  it("濁音と半濁音も入っている", () => {
    const dakuon = [
      ..."がぎぐげご",
      ..."ざじずぜぞ",
      ..."だぢづでど",
      ..."ばびぶべぼ",
      ..."ぱぴぷぺぽ",
    ];
    for (const kana of dakuon) {
      expect(getRomajiCandidates(kana), `「${kana}」が無い`).toBeDefined();
    }
  });

  it("小書き文字、長音、読点、句点も入っている", () => {
    for (const kana of [..."ぁぃぅぇぉゃゅょゎー、。"]) {
      expect(getRomajiCandidates(kana), `「${kana}」が無い`).toBeDefined();
    }
  });

  it("「ん」「っ」は、次の文字しだいで打ち方が変わるので、このテーブルには無い", () => {
    expect(getRomajiCandidates("ん")).toBeUndefined();
    expect(getRomajiCandidates("っ")).toBeUndefined();
  });

  it("テーブルに無い文字は undefined を返す", () => {
    expect(getRomajiCandidates("漢")).toBeUndefined();
    expect(getRomajiCandidates("a")).toBeUndefined();
    expect(getRomajiCandidates("")).toBeUndefined();
    // Map を使っているので、Object のプロパティ名を引いても誤って値が返らない
    expect(getRomajiCandidates("constructor")).toBeUndefined();
  });

  it("SUPPORTED_KANA の中に、重複するかなが無い", () => {
    expect(new Set(SUPPORTED_KANA).size).toBe(SUPPORTED_KANA.length);
  });

  describe("全エントリー共通の決まり", () => {
    for (const kana of SUPPORTED_KANA) {
      it(`「${kana}」: 候補が1つ以上あり、使ってよい文字だけ`, () => {
        const candidates = getRomajiCandidates(kana) ?? [];
        expect(candidates.length).toBeGreaterThan(0);
        for (const candidate of candidates) {
          expect(candidate).toMatch(ALLOWED_CANDIDATE);
        }
      });

      it(`「${kana}」: 候補が重複せず、候補同士で前方一致しない`, () => {
        expectNoPrefixConflict(kana, getRomajiCandidates(kana) ?? []);
      });
    }
  });
});

describe("ローマ字テーブル（2文字の組）", () => {
  it("拗音: い段 + ゃゅょ の組がそろっている", () => {
    const iRow = [..."きしちにひみりぎじぢびぴ"];
    for (const first of iRow) {
      for (const second of [..."ゃゅょ"]) {
        expect(getComboCandidates(first, second), `「${first}${second}」が無い`).toBeDefined();
      }
    }
  });

  it("基本の打ち方が先頭にある（きゃ=kya、しゃ=sya、ふぁ=fa）", () => {
    expect(getComboCandidates("き", "ゃ")?.[0]).toBe("kya");
    expect(getComboCandidates("し", "ゃ")?.[0]).toBe("sya");
    expect(getComboCandidates("ふ", "ぁ")?.[0]).toBe("fa");
  });

  it("分けて打つ方法（kixya / kilya）も候補に入っている", () => {
    const kya = getComboCandidates("き", "ゃ") ?? [];
    expect(kya).toContain("kixya");
    expect(kya).toContain("kilya");
    const sha = getComboCandidates("し", "ゃ") ?? [];
    expect(sha).toContain("sha");
    expect(sha).toContain("shixya");
  });

  it("組になっていない文字の並びは undefined", () => {
    expect(getComboCandidates("あ", "ゃ")).toBeUndefined();
    expect(getComboCandidates("き", "あ")).toBeUndefined();
    expect(getComboCandidates("", "")).toBeUndefined();
    expect(getComboCandidates("constru", "ctor")).toBeUndefined();
  });

  it("SUPPORTED_COMBOS の中に、重複する組が無い", () => {
    expect(new Set(SUPPORTED_COMBOS).size).toBe(SUPPORTED_COMBOS.length);
  });

  describe("全ての組共通の決まり", () => {
    for (const combo of SUPPORTED_COMBOS) {
      it(`「${combo}」: 使ってよい文字だけで、候補同士が前方一致しない`, () => {
        const [first = "", second = ""] = Array.from(combo);
        const candidates = getComboCandidates(first, second) ?? [];
        expect(candidates.length).toBeGreaterThan(0);
        for (const candidate of candidates) {
          expect(candidate).toMatch(ALLOWED_CANDIDATE);
        }
        expectNoPrefixConflict(combo, candidates);
      });
    }
  });
});
