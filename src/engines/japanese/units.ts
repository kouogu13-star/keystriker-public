// お題の読み（ひらがな）を、「打つ単位（ユニット）」に分ける。
//
// 単位の種類:
// - normal : 普通のかな1文字、または拗音のような2文字の組。打ち方は romajiTable.ts から引く
// - n      : 「ん」。n 1回で済むか nn が要るかは次の文字しだいなので、ここで決める
// - sokuon : 「っ」。次の子音を重ねる打ち方（kka）と、単独の打ち方（xtu）がある

import { EmptyReadingError, UnsupportedCharacterError } from "./errors";
import { getComboCandidates, getRomajiCandidates } from "./romajiTable";

export type UnitKind = "normal" | "n" | "sokuon";

export interface KanaUnit {
  readonly kind: UnitKind;
  /** この単位に対応するかな（例: "き", "きゃ", "ん"） */
  readonly kana: string;
  /** かなの数（きゃ は 2）。進捗の表示に使う */
  readonly kanaLength: number;
  /** 打ち方の候補。先頭が基本の打ち方。「っ」の重ね打ちは、ここには入れない（エンジンが扱う） */
  readonly candidates: readonly string[];
}

/** 「っ」を単独で打つ方法 */
const SOKUON_CANDIDATES: readonly string[] = ["xtu", "ltu", "xtsu", "ltsu"];

/** 「ん」を、n 1回で打てない場合の方法 */
const N_CANDIDATES_STRICT: readonly string[] = ["nn", "xn"];

/** 「ん」を、n 1回でも打てる場合の方法（n 1回が基本の打ち方になる） */
const N_CANDIDATES_WITH_SINGLE: readonly string[] = ["n", "nn", "xn"];

/** n 1回の直後に来ると、「な行」「や行」や母音と区別がつかなくなる文字 */
const AMBIGUOUS_AFTER_N = "aiueony";

/**
 * 「ん」を n 1回で打てるか。
 * 次が「子音で始まる普通のかな」のときだけ。母音・な行・や行（n+a=な、n+y=にゃ になるため）や、
 * 末尾・「っ」・記号の前では、nn を求める。
 */
function canTypeSingleN(next: KanaUnit | undefined): boolean {
  if (next === undefined || next.kind !== "normal") {
    return false;
  }
  return next.candidates.every((candidate) => {
    const head = candidate.charAt(0);
    return /^[a-z]$/.test(head) && !AMBIGUOUS_AFTER_N.includes(head);
  });
}

/**
 * 読みを、打つ単位に分ける。
 * @throws EmptyReadingError 読みが空のとき
 * @throws UnsupportedCharacterError 対応していない文字が入っているとき
 */
export function buildUnits(reading: string): readonly KanaUnit[] {
  // Array.from は、サロゲートペア（𠮷 のような文字）も1文字として数える
  const chars = Array.from(reading);
  if (chars.length === 0) {
    throw new EmptyReadingError();
  }

  // 1回目: 「ん」の打ち方は仮置きにして、単位に分ける
  const raw: KanaUnit[] = [];
  let index = 0;
  while (index < chars.length) {
    const first = chars[index] ?? "";
    const second = chars[index + 1];

    if (first === "っ") {
      raw.push({ kind: "sokuon", kana: first, kanaLength: 1, candidates: SOKUON_CANDIDATES });
      index += 1;
      continue;
    }
    if (first === "ん") {
      raw.push({ kind: "n", kana: first, kanaLength: 1, candidates: N_CANDIDATES_STRICT });
      index += 1;
      continue;
    }
    if (second !== undefined) {
      const combo = getComboCandidates(first, second);
      if (combo !== undefined) {
        raw.push({ kind: "normal", kana: first + second, kanaLength: 2, candidates: combo });
        index += 2;
        continue;
      }
    }
    const single = getRomajiCandidates(first);
    if (single === undefined) {
      throw new UnsupportedCharacterError(first, index);
    }
    raw.push({ kind: "normal", kana: first, kanaLength: 1, candidates: single });
    index += 1;
  }

  // 2回目: 「ん」を、次の単位を見て決める
  return raw.map((unit, position) => {
    if (unit.kind !== "n") {
      return unit;
    }
    const candidates = canTypeSingleN(raw[position + 1]) ? N_CANDIDATES_WITH_SINGLE : N_CANDIDATES_STRICT;
    return { ...unit, candidates };
  });
}
