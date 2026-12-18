// BATTLE RACE で、お題の大きな文字の上に一瞬だけ大きく出す知らせ（2026-12-18）。
// おぐこうが遊んで「どうやって攻撃されているのかが分からない」。上の COMBO と GUARD の段にしか出ていなかったので、
// 打っている間の目線（お題とかなの列）の近くに、起きたことを大きく出す。どの知らせを出すかの決まりをここに置き、テストで確かめる。

import type { AttackResult } from "./battleRace";

/**
 * 知らせの種類。
 * - attackHit: コンボ攻撃が出て、CPU がひるんだ
 * - attackNoEffect: コンボ攻撃が出たが、効かなかった（ひるみの上限か、CPU がもうゴールしていた）
 * - guardWarning: 次の語で加速攻撃が来る（ガードの語の1つ前の語に入ったとき）
 * - guardStart: いまの語がガードの語になった
 * - guardBlocked: ガード成功
 * - rush: ガード失敗で、CPU が加速を始めた
 */
export type BattleCalloutKind = "attackHit" | "attackNoEffect" | "guardWarning" | "guardStart" | "guardBlocked" | "rush";

/** 1キーを受けた後に分かっていること */
export interface BattleCalloutInput {
  /** このキーでコンボ攻撃が出たなら、その結果。出ていなければ null */
  readonly attack: AttackResult | null;
  /** このキーでガードに成功した */
  readonly guardBlocked: boolean;
  /** このキーでガードに失敗して、実際に CPU が加速した（CPU がもうゴールしていたら加速しないので false） */
  readonly rushApplied: boolean;
  /** このキーで語を打ち切って次の語に進むなら、その語（0 始まり）。進まなければ null */
  readonly nextWord: number | null;
  /** ガードする語（0 始まり）。加速攻撃の無い試合は null */
  readonly guardWord: number | null;
  /** ガードの結果がまだ決まっていない */
  readonly guardPending: boolean;
}

/**
 * 出す知らせを順番に並べる（多くて2つ）。
 * 先頭は battleCallout と同じ。同じキーでコンボ攻撃などとガードの語への出入りが重なったら、ガードの知らせを2つ目に続ける。
 * 攻撃の後にガードの語が来るのはよくあり、ガードの知らせが消えると「ガードの語だと気づかないまま失敗」になるため（12/18 の自動プレイで見つけた）
 */
export function battleCalloutQueue(input: BattleCalloutInput): BattleCalloutKind[] {
  const first = battleCallout(input);
  if (first === null) {
    return [];
  }
  const guardOnly = battleCallout({ ...input, attack: null, guardBlocked: false, rushApplied: false });
  return guardOnly !== null && guardOnly !== first ? [first, guardOnly] : [first];
}

/**
 * 出す知らせを1つ選ぶ。同じキーで2つ起きたときは、勝ち負けへの影響が大きい方を出す。
 * 順番: 加速 > ガード成功 > コンボ攻撃 > ガードの語に入った > 予告
 */
export function battleCallout(input: BattleCalloutInput): BattleCalloutKind | null {
  if (input.rushApplied) {
    return "rush";
  }
  if (input.guardBlocked) {
    return "guardBlocked";
  }
  if (input.attack !== null) {
    return input.attack === "hit" ? "attackHit" : "attackNoEffect";
  }
  if (input.nextWord !== null && input.guardWord !== null && input.guardPending) {
    if (input.nextWord === input.guardWord) {
      return "guardStart";
    }
    if (input.nextWord === input.guardWord - 1) {
      return "guardWarning";
    }
  }
  return null;
}
