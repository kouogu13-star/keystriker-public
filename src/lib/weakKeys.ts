// 苦手キーを、保存した記録から決める（C2「苦手キーが敵の弱点」。おぐこう確定 2026-10-26）。
// - 最近20回の記録を見る。どの速さで遊んだ回も入れる
// - 5回以上「打った」キーのうち、2回以上ミスしたものが候補
// - 候補のうち、ミス率（ミスした回数 ÷ 打った回数）の高い上位3つ
// 「打った回数」は、打ち直しを数えない「お題にそのキーが出てきた回数」（おぐこう確定 2026-10-28）。
//   記録の expectedCounts は、ミスして打ち直した回も「押すべきだった回」に数えているので、そこからミスの数を引く。
//   例: u が3回出るお題で3回ミスすると、expectedCounts の u は 6。打ち直しを数えると「6回打って3回ミス」になり、
//   1回遊んだだけで苦手キーになってしまう（「最近20回」にした狙いと合わない）。出てきた回数なら「3回打って3回ミス」で、まだ候補にしない
// - 条件に届くキーが1つもなければ、空（弱点の印を出さない）
// 最近5回ではなく20回にしたのは、5回だとキーごとの回数が少なすぎて、1回のミスで苦手扱いになるため。
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

import type { SessionRecord, SessionRecordV2 } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { isShiftSlip } from "./missKeys";

/** 何回分の記録から決めるか */
export const WEAK_RECENT_COUNT = 20;
/** 候補になるのに要る「打った回数」（お題にそのキーが出てきた回数） */
export const WEAK_MIN_ATTEMPTS = 5;
/** 候補になるのに要る「ミスした回数」 */
export const WEAK_MIN_MISSES = 2;
/** 苦手キーとして出す数 */
export const WEAK_TOP_COUNT = 3;

export interface WeakKey {
  /** 押すべきだったキー */
  readonly key: string;
  /** 打った回数（お題にそのキーが出てきた回数。ミスして打ち直した回は数えない） */
  readonly attempts: number;
  /** ミスした回数 */
  readonly misses: number;
  /** ミス率（ミスした回数 ÷ 打った回数）。1つの場所で何回もミスすると、1 を超えることがある */
  readonly missRate: number;
}

/** 記録の新しい方から、キーごとの打った回数とミスを数える */
function countKeys(records: readonly SessionRecord[]): WeakKey[] {
  const recent = records
    .filter((record): record is SessionRecordV2 => record.version === 2)
    .slice(-WEAK_RECENT_COUNT);

  // 押すべきだった回数（打ち直しも含む）と、ミスした回数を、キーごとに足し合わせる
  // Shift の押し間違い（英語の大文字。missKeys.ts の isShiftSlip）は、キーの場所は合っているので、ミスに数えない。
  // ただし打ち直しの分は押すべきだった回数に入っているので、打った回数を出すときは、すべてのミスを引く
  const expected = new Map<string, number>();
  const misses = new Map<string, number>();
  const allMisses = new Map<string, number>();
  for (const record of recent) {
    for (const [key, count] of Object.entries(record.expectedCounts)) {
      expected.set(key, (expected.get(key) ?? 0) + count);
    }
    for (const miss of record.misses) {
      allMisses.set(miss.expected, (allMisses.get(miss.expected) ?? 0) + 1);
      if (!isShiftSlip(miss.expected, miss.pressed)) {
        misses.set(miss.expected, (misses.get(miss.expected) ?? 0) + 1);
      }
    }
  }

  return Array.from(expected, ([key, expectedCount]) => {
    const missCount = misses.get(key) ?? 0;
    // 打った回数 = 押すべきだった回数 − ミスした回数（打ち直しの分を引く）。
    // ミスのたびに同じキーを押し直すので、押すべきだった回数はミスの数だけ多くなっている。
    // 手で書き換えた記録などで引き算がマイナスになっても、壊れた数にしないよう 0 で止める
    const attempts = Math.max(0, expectedCount - (allMisses.get(key) ?? 0));
    return { key, attempts, misses: missCount, missRate: attempts > 0 ? missCount / attempts : 0 };
  });
}

/**
 * 記録から、苦手キー（多くて3つ、ミス率の高い順）を決める。
 * 押すべきキーごとの回数を持つのは版2の記録だけなので、版1の記録は数えない。
 * 「最近20回」は、版2の記録のうち新しい方の20回（版1が混ざっていても、数えられる回数を減らさないため）
 * @param records 保存した記録。古い順（後ろほど新しい）に並んでいること（SessionRepository の findAll の順）
 */
export function weakKeysFrom(records: readonly SessionRecord[]): WeakKey[] {
  return sortByMissRate(
    countKeys(records).filter((key) => key.attempts >= WEAK_MIN_ATTEMPTS && key.misses >= WEAK_MIN_MISSES),
  ).slice(0, WEAK_TOP_COUNT);
}

/**
 * 次の試合の語に多めに入れるキー（多くて3つ）。苦手キーを先に入れ、空きがあれば「苦手かもしれないキー」を足す（2026-12-29）。
 * 苦手かもしれないキー = ミスしたことがあるのに、打った回数が WEAK_MIN_ATTEMPTS に届かず、まだ苦手と決められないキー。
 * z や f のように出番の少ないキーは、これが無いと5回打つまでに何試合もかかり、苦手だと分かること自体が遅れるため。
 * 出番を増やすと、苦手と決まるか、外れるかが早く分かる。画面の弱点の印 ◆ には使わない
 */
export function practiceKeysFrom(records: readonly SessionRecord[]): string[] {
  const suspects = countKeys(records).filter(
    (key) => key.misses > 0 && key.attempts > 0 && key.attempts < WEAK_MIN_ATTEMPTS,
  );
  return [...weakKeysFrom(records), ...sortByMissRate(suspects)].slice(0, WEAK_TOP_COUNT).map((weak) => weak.key);
}

function sortByMissRate(candidates: WeakKey[]): WeakKey[] {
  // ミス率が高い順。同じなら、ミスした回数が多い順。それも同じなら、キーの文字の順（毎回同じ結果にするため）
  return candidates.sort((a, b) => {
    // ミス率は割り算で小数の誤差が出るので、掛け算で比べる（a.misses / a.attempts と b.misses / b.attempts）
    const byRate = b.misses * a.attempts - a.misses * b.attempts;
    if (byRate !== 0) {
      return byRate;
    }
    if (b.misses !== a.misses) {
      return b.misses - a.misses;
    }
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  });
}
