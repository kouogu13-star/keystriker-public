// ひらがな → ローマ字の変換テーブル。
// if文を並べずに、「データ」として持つ。入力方式を足したいときは、ここの候補を足すだけで済む。
//
// 決まり:
// - 候補の先頭が「基本の打ち方」。画面に表示したり、expectedKey に記録したりするのは先頭の候補。
// - 候補は半角の英小文字か、記号（- , .）だけ。
// - 同じかな（または拗音の組）の候補同士で、前方一致してはいけない。
//   この決まりは romajiTable.test.ts で守られている。
//
// このファイルに入っていないもの:
// - 「ん」と「っ」は、次の文字しだいで打ち方が変わるため、units.ts が組み立てる。

/** かな1文字と、その打ち方の候補（先頭が基本の打ち方） */
type RomajiEntry = readonly [kana: string, candidates: readonly string[]];

const ENTRIES: readonly RomajiEntry[] = [
  // あ行
  ["あ", ["a"]],
  ["い", ["i"]],
  ["う", ["u"]],
  ["え", ["e"]],
  ["お", ["o"]],
  // か行
  ["か", ["ka"]],
  ["き", ["ki"]],
  ["く", ["ku"]],
  ["け", ["ke"]],
  ["こ", ["ko"]],
  // さ行
  ["さ", ["sa"]],
  ["し", ["si", "shi"]],
  ["す", ["su"]],
  ["せ", ["se"]],
  ["そ", ["so"]],
  // た行
  ["た", ["ta"]],
  ["ち", ["ti", "chi"]],
  ["つ", ["tu", "tsu"]],
  ["て", ["te"]],
  ["と", ["to"]],
  // な行
  ["な", ["na"]],
  ["に", ["ni"]],
  ["ぬ", ["nu"]],
  ["ね", ["ne"]],
  ["の", ["no"]],
  // は行
  ["は", ["ha"]],
  ["ひ", ["hi"]],
  ["ふ", ["hu", "fu"]],
  ["へ", ["he"]],
  ["ほ", ["ho"]],
  // ま行
  ["ま", ["ma"]],
  ["み", ["mi"]],
  ["む", ["mu"]],
  ["め", ["me"]],
  ["も", ["mo"]],
  // や行
  ["や", ["ya"]],
  ["ゆ", ["yu"]],
  ["よ", ["yo"]],
  // ら行
  ["ら", ["ra"]],
  ["り", ["ri"]],
  ["る", ["ru"]],
  ["れ", ["re"]],
  ["ろ", ["ro"]],
  // わ行
  ["わ", ["wa"]],
  ["を", ["wo"]],
  // が行
  ["が", ["ga"]],
  ["ぎ", ["gi"]],
  ["ぐ", ["gu"]],
  ["げ", ["ge"]],
  ["ご", ["go"]],
  // ざ行
  ["ざ", ["za"]],
  ["じ", ["zi", "ji"]],
  ["ず", ["zu"]],
  ["ぜ", ["ze"]],
  ["ぞ", ["zo"]],
  // だ行
  ["だ", ["da"]],
  ["ぢ", ["di"]],
  ["づ", ["du"]],
  ["で", ["de"]],
  ["ど", ["do"]],
  // ば行
  ["ば", ["ba"]],
  ["び", ["bi"]],
  ["ぶ", ["bu"]],
  ["べ", ["be"]],
  ["ぼ", ["bo"]],
  // ぱ行
  ["ぱ", ["pa"]],
  ["ぴ", ["pi"]],
  ["ぷ", ["pu"]],
  ["ぺ", ["pe"]],
  ["ぽ", ["po"]],
  // 小書き文字（単独で打つとき。拗音の途中の「き ゃ」のような打ち方にも使う）
  ["ぁ", ["xa", "la"]],
  ["ぃ", ["xi", "li"]],
  ["ぅ", ["xu", "lu"]],
  ["ぇ", ["xe", "le"]],
  ["ぉ", ["xo", "lo"]],
  ["ゃ", ["xya", "lya"]],
  ["ゅ", ["xyu", "lyu"]],
  ["ょ", ["xyo", "lyo"]],
  ["ゎ", ["xwa", "lwa"]],
  // 長音と句読点
  ["ー", ["-"]],
  ["、", [","]],
  ["。", ["."]],
];

/** かな → 候補の辞書。Map を使うのは、"constructor" のような名前を誤って引かないため。 */
const TABLE: ReadonlyMap<string, readonly string[]> = new Map(ENTRIES);

/** 2文字を1つの音として打つ組（拗音など）の、基本の打ち方。[1文字目, 2文字目, 打ち方の候補] */
type ComboBase = readonly [first: string, second: string, base: readonly string[]];

const COMBO_BASES: readonly ComboBase[] = [
  // 拗音（い段 + ゃゅょ）
  ["き", "ゃ", ["kya"]],
  ["き", "ゅ", ["kyu"]],
  ["き", "ょ", ["kyo"]],
  ["し", "ゃ", ["sya", "sha"]],
  ["し", "ゅ", ["syu", "shu"]],
  ["し", "ょ", ["syo", "sho"]],
  ["ち", "ゃ", ["tya", "cha", "cya"]],
  ["ち", "ゅ", ["tyu", "chu", "cyu"]],
  ["ち", "ょ", ["tyo", "cho", "cyo"]],
  ["に", "ゃ", ["nya"]],
  ["に", "ゅ", ["nyu"]],
  ["に", "ょ", ["nyo"]],
  ["ひ", "ゃ", ["hya"]],
  ["ひ", "ゅ", ["hyu"]],
  ["ひ", "ょ", ["hyo"]],
  ["み", "ゃ", ["mya"]],
  ["み", "ゅ", ["myu"]],
  ["み", "ょ", ["myo"]],
  ["り", "ゃ", ["rya"]],
  ["り", "ゅ", ["ryu"]],
  ["り", "ょ", ["ryo"]],
  ["ぎ", "ゃ", ["gya"]],
  ["ぎ", "ゅ", ["gyu"]],
  ["ぎ", "ょ", ["gyo"]],
  ["じ", "ゃ", ["zya", "ja", "jya"]],
  ["じ", "ゅ", ["zyu", "ju", "jyu"]],
  ["じ", "ょ", ["zyo", "jo", "jyo"]],
  ["ぢ", "ゃ", ["dya"]],
  ["ぢ", "ゅ", ["dyu"]],
  ["ぢ", "ょ", ["dyo"]],
  ["び", "ゃ", ["bya"]],
  ["び", "ゅ", ["byu"]],
  ["び", "ょ", ["byo"]],
  ["ぴ", "ゃ", ["pya"]],
  ["ぴ", "ゅ", ["pyu"]],
  ["ぴ", "ょ", ["pyo"]],
  // 外来語でよく使う組
  ["ふ", "ぁ", ["fa"]],
  ["ふ", "ぃ", ["fi"]],
  ["ふ", "ぇ", ["fe"]],
  ["ふ", "ぉ", ["fo"]],
  ["て", "ぃ", ["thi"]],
  ["て", "ゅ", ["thu"]],
  ["で", "ぃ", ["dhi"]],
  ["で", "ゅ", ["dhu"]],
  ["し", "ぇ", ["she", "sye"]],
  ["ち", "ぇ", ["che", "tye", "cye"]],
  ["じ", "ぇ", ["je", "zye", "jye"]],
  ["う", "ぃ", ["wi", "whi"]],
  ["う", "ぇ", ["we", "whe"]],
];

/**
 * 組の候補を作る。基本の打ち方のあとに、「1文字目 + 小書き文字」と分けて打つ方法も足す。
 * 例: きゃ → kya, kixya, kilya
 */
function buildComboCandidates(first: string, second: string, base: readonly string[]): readonly string[] {
  const firstCandidates = TABLE.get(first) ?? [];
  const smallCandidates = TABLE.get(second) ?? [];
  const split: string[] = [];
  for (const f of firstCandidates) {
    for (const s of smallCandidates) {
      split.push(f + s);
    }
  }
  return [...base, ...split];
}

const COMBO_TABLE: ReadonlyMap<string, readonly string[]> = new Map(
  COMBO_BASES.map(([first, second, base]) => [first + second, buildComboCandidates(first, second, base)]),
);

/** テーブルに入っているかな（1文字。テストや画面の表示用） */
export const SUPPORTED_KANA: readonly string[] = ENTRIES.map(([kana]) => kana);

/** テーブルに入っている、2文字で1つの音になる組（拗音など） */
export const SUPPORTED_COMBOS: readonly string[] = COMBO_BASES.map(([first, second]) => first + second);

/**
 * かな1文字の打ち方の候補を返す。先頭が基本の打ち方。
 * テーブルに無い文字なら undefined を返す。「ん」「っ」はここには無い。
 */
export function getRomajiCandidates(kana: string): readonly string[] | undefined {
  return TABLE.get(kana);
}

/**
 * 2文字で1つの音になる組（きゃ、ふぁ など）の打ち方の候補を返す。先頭が基本の打ち方。
 * 組になっていなければ undefined を返す。
 */
export function getComboCandidates(first: string, second: string): readonly string[] | undefined {
  return COMBO_TABLE.get(first + second);
}
