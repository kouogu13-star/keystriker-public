import { describe, expect, it } from "vitest";
import { SUPPORTED_KANA, getRomajiCandidates } from "./romajiTable";

describe("ローマ字テーブル", () => {
  it("基本の五十音がすべて入っている（「ん」は次のステップなので除く）", () => {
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
      it(`「${kana}」: 候補が1つ以上あり、すべて半角の英小文字だけ`, () => {
        const candidates = getRomajiCandidates(kana) ?? [];
        expect(candidates.length).toBeGreaterThan(0);
        for (const candidate of candidates) {
          expect(candidate).toMatch(/^[a-z]+$/);
        }
      });

      it(`「${kana}」: 候補が重複せず、候補同士で前方一致しない`, () => {
        const candidates = getRomajiCandidates(kana) ?? [];
        expect(new Set(candidates).size).toBe(candidates.length);
        for (const a of candidates) {
          for (const b of candidates) {
            if (a === b) continue;
            expect(b.startsWith(a), `"${a}" が "${b}" の前方一致になっている`).toBe(false);
          }
        }
      });
    }
  });
});
