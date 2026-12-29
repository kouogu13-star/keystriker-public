// 1試合（連続した10語）の組み立て。
// 決まり（おぐこう了承 2026-11-01）
// - 1試合は10語。お題の中から試合ごとにランダムに選ぶ（同じ試合番号なら同じ並び。「もう一度」で同じ10語になる）
// - 1語打ち切ったら、待たずに次の語へ進む。カウントダウンは試合の最初の1回だけ
// - CPU も10語を止まらずに打つ。CPU の道筋は、各語の「画面に見せている打ち方」をつなげたもの
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

/** 1試合の語数 */
export const MATCH_WORDS = 10;

/**
 * 決まった種（seed）から、毎回同じ並びの乱数を出す関数を作る（mulberry32 という小さな乱数の作り方）。
 * Math.random と違い、同じ種なら同じ結果になるので、「もう一度」で同じ10語を出せて、テストもできる
 */
export function seededRandom(seed: number): () => number {
  let state = Math.trunc(seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 何試合目か（0 始まり）から、その試合の10語を選ぶ種を決める。
 * 種 = 画面を開いたときに決めた種（seedBase） + 何試合目か。何試合目かは一周させない。
 * 前は、お題の数（25）で一周する番号を足していたので、26試合目から1試合目と同じ種・同じ10語に戻っていた
 * （2026-11-13 に見つけた）。「もう一度」は同じ何試合目かなので、同じ種・同じ10語になる
 * @param seedBase 画面を開いたときに決めた種
 * @param matchCount 何試合目か（0 始まり）。マイナスや小数が来ても壊れないよう、0 以上の整数にそろえる
 */
export function matchSeed(seedBase: number, matchCount: number): number {
  return seedBase + Math.max(0, Math.trunc(matchCount));
}

/**
 * 試合で打つ語を選ぶ。重ならないように選び、並びもばらばらにする。
 * お題が count より少なければ、ある分だけ（全部）を並べ替えて返す。元の配列は変えない
 * @param items お題の一覧
 * @param seed 種。同じ種なら同じ結果
 * @param count 選ぶ数
 */
export function pickMatchItems<T>(items: readonly T[], seed: number, count: number = MATCH_WORDS): T[] {
  const random = seededRandom(seed);
  const shuffled = [...items];
  // フィッシャー–イェーツの並べ替え（どの並びも同じ確率で出る）
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = shuffled[i];
    const b = shuffled[j];
    if (a !== undefined && b !== undefined) {
      shuffled[i] = b;
      shuffled[j] = a;
    }
  }
  return shuffled.slice(0, Math.max(0, Math.trunc(count)));
}

/** 苦手キー1つにつき、試合に入れる語の数。3つあっても6語までなので、残りはふつうに選んだ語になる */
export const WORDS_PER_WEAK_KEY = 2;
/** 言葉を避ける、直前の試合の数 */
export const AVOID_RECENT_MATCHES = 10;
/** 苦手キーの語が足りないときでも、必ず避ける直前の試合の数 */
export const AVOID_ALWAYS_MATCHES = 2;
/** 1試合に混ぜる「ひとこと」（短い文）の数。残りは名詞 */
export const PHRASES_PER_MATCH = 3;

/** 試合の語を選ぶときに考えに入れるもの。試合の間は変えない（変えると「もう一度」で違う語になる） */
export interface PickHints {
  /** 多めに入れるキー（weakKeys.ts の practiceKeysFrom。苦手キーが先） */
  readonly practiceKeys: readonly string[];
  /** 直前の試合で出た語の id。新しい試合が先 */
  readonly avoidIds: readonly string[];
}

/**
 * 練習になる10語を選ぶ（2026-12-29）。
 * - 「ひとこと」を PHRASES_PER_MATCH 個混ぜ、残りは名詞にする（ひとことが無い英語では、全部が単語）
 * - 直前の試合で出た語は避ける。お題が少なくて選べる語が減りすぎるときは、古い試合の語から避けるのをやめる
 * - 苦手キーは、それぞれ WORDS_PER_WEAK_KEY 語には入るようにする。前は完全にランダムだったので、
 *   z や f のような出番の少ないキーが苦手だと、見つけても練習する機会がほとんど無かった
 * 同じ種と同じ hints なら、いつも同じ10語になる
 * @param keysOf その語を打つときに押すキーの集まり
 */
export function pickPracticeItems<T extends { readonly id: string; readonly category: string }>(
  items: readonly T[],
  seed: number,
  hints: PickHints,
  keysOf: (item: T) => ReadonlySet<string>,
  count: number = MATCH_WORDS,
): T[] {
  // 避けた後も、1試合の3倍は選べる語を残す
  const avoidIds = hints.avoidIds.slice(0, Math.max(0, items.length - count * 3));
  const avoid = new Set(avoidIds);
  const shuffled = pickMatchItems(items, seed, items.length);
  const fresh = shuffled.filter((item) => !avoid.has(item.id));
  const isPhrase = (item: T): boolean => item.category === "phrase";
  const phrases = fresh.filter(isPhrase).slice(0, PHRASES_PER_MATCH);
  const words = fresh.filter((item) => !isPhrase(item)).slice(0, count - phrases.length);
  const chosen = new Set([...phrases, ...words]);
  // 混ぜた順のまま取り出すので、ひとことの出る場所は試合ごとに変わる
  const picked = shuffled.filter((item) => chosen.has(item));
  // 苦手キーの語の候補。避けていない語を先に使い、無ければ、少し前の試合の語を古い順に使う
  // （同じ語が直前2試合にも出ていれば、使わない）
  const always = new Set(avoidIds.slice(0, AVOID_ALWAYS_MATCHES * count));
  const older = [...new Set(avoidIds.slice(AVOID_ALWAYS_MATCHES * count).reverse())].filter((id) => !always.has(id));
  const rest = [
    ...fresh.filter((item) => !chosen.has(item)),
    ...older.flatMap((id) => items.filter((item) => item.id === id)),
  ];
  const has = (item: T, key: string): boolean => keysOf(item).has(key);
  const countOf = (key: string): number => picked.filter((item) => has(item, key)).length;
  // 入れ替えてよい語か。ほかの苦手キーの数を減らさない語だけを外す
  const canDrop = (item: T): boolean =>
    hints.practiceKeys.every((key) => !has(item, key) || countOf(key) > WORDS_PER_WEAK_KEY);
  for (const key of hints.practiceKeys) {
    while (countOf(key) < WORDS_PER_WEAK_KEY) {
      // ひとことの数を変えないよう、ひとことどうし・名詞どうしで入れ替える。名詞の候補が無ければ、ひとことで探す
      const candidates = [false, true].map((phrase) => ({
        from: rest.findIndex((item) => isPhrase(item) === phrase && has(item, key)),
        to: picked.findIndex((item) => isPhrase(item) === phrase && !has(item, key) && canDrop(item)),
      }));
      const { from, to } = candidates.find((swap) => swap.from >= 0 && swap.to >= 0) ?? { from: -1, to: -1 };
      const added = rest[from];
      const dropped = picked[to];
      if (added === undefined || dropped === undefined) {
        break;
      }
      picked[to] = added;
      rest[from] = dropped;
    }
  }
  return picked;
}

/** 直前の試合で出た語の id。同じ10語の「もう一度」は1試合と数える */
export function recentTopicIds(topicIds: readonly string[], matches: number = AVOID_RECENT_MATCHES): string[] {
  const recent: string[] = [];
  for (let index = topicIds.length - 1; index >= 0 && recent.length < matches; index -= 1) {
    const topicId = topicIds[index];
    if (topicId !== undefined && !recent.includes(topicId)) {
      recent.push(topicId);
    }
  }
  return recent.flatMap((topicId) => topicId.split(","));
}

/** 試合全体を、CPU が続けて走るための道筋 */
export interface MatchCourse {
  /** 1キーごとの「試合の最初から数えて、打ち切ったかなの数」。長さが、試合全体の画面に見せている打ち方のキー数 */
  readonly strokes: readonly number[];
  /** 各語の最初のかなが、試合全体で何かな目か（0 始まり）。[0, 7, 13, …] */
  readonly wordStartKana: readonly number[];
  /** 試合全体のかなの数 */
  readonly totalKana: number;
}

/**
 * 各語の画面に見せている打ち方（shownStrokeProgress の返り値）をつなげて、試合全体の道筋を作る。
 * 2語目からは、それまでの語のかなの数を足して、試合全体の数にする
 * @param wordStrokes 語ごとの shownStrokeProgress の返り値（最後の値が、その語のかなの数）
 */
export function buildMatchCourse(wordStrokes: readonly (readonly number[])[]): MatchCourse {
  const strokes: number[] = [];
  const wordStartKana: number[] = [];
  let offset = 0;
  for (const progress of wordStrokes) {
    wordStartKana.push(offset);
    for (const kana of progress) {
      strokes.push(offset + kana);
    }
    offset += progress[progress.length - 1] ?? 0;
  }
  return { strokes, wordStartKana, totalKana: offset };
}

/** 試合全体で何かな目かを、「何語目の何かな目か」に直したもの */
export interface KanaLocation {
  /** 何語目か（0 始まり） */
  readonly word: number;
  /** その語の中で、打ち切ったかなの数 */
  readonly kana: number;
  /** 試合を全部打ち切ったか */
  readonly finished: boolean;
}

/**
 * 試合全体で打ち切ったかなの数を、「いま何語目を打っていて、その語の何かなまで打ったか」に直す。
 * ちょうど語の切れ目にいるときは、次の語の 0 かな目として返す（最後の語を打ち切ったときだけは、最後の語のまま）
 * @param globalKana 試合全体で打ち切ったかなの数（cpuKanaAt の返り値）
 * @param course 試合の道筋
 */
export function locateKana(globalKana: number, course: MatchCourse): KanaLocation {
  const words = course.wordStartKana.length;
  if (words === 0) {
    return { word: 0, kana: 0, finished: true };
  }
  const total = course.totalKana;
  const kana = Math.min(Math.max(0, Math.trunc(globalKana)), total);
  if (kana >= total) {
    const lastStart = course.wordStartKana[words - 1] ?? 0;
    return { word: words - 1, kana: total - lastStart, finished: true };
  }
  // 最初のかなが kana 以下の、いちばん後ろの語
  let word = 0;
  for (let i = 0; i < words; i += 1) {
    if ((course.wordStartKana[i] ?? 0) <= kana) {
      word = i;
    }
  }
  return { word, kana: kana - (course.wordStartKana[word] ?? 0), finished: false };
}
