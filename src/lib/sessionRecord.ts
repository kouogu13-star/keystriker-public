// 保存した1回分の記録（SessionRecord）を読むための関数たち。
// - parseSessionRecord: 保存場所から読んだ値が、正しい形かを1件ずつ確かめる
// - typingWpm: 「最初に押したキーから打ち切りまで」の打つ速さ（WPM）
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

import type { Language, SessionCpu, SessionMiss, SessionRecord } from "@/types/typing";
import { CPU_SPEEDS, type CpuSpeedId } from "./cpuSpeed";

/** 1単語を5打と数える（stats.ts・cpuRival.ts と同じ物差し） */
const KEYS_PER_WORD = 5;
const MS_PER_MINUTE = 60_000;

const LANGUAGES: readonly Language[] = ["ja", "en"];

/** 中身を見る前の「キーと値の組」かどうか。配列や null は外す */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 0 以上の有限の数か（時間やキー数に使う） */
function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value);
}

function isCpuSpeedId(value: unknown): value is CpuSpeedId {
  return CPU_SPEEDS.some((speed) => speed.id === value);
}

function parseCpu(value: unknown): SessionCpu | null {
  if (!isObject(value)) {
    return null;
  }
  const { kind, speed, wpm, reactionMs } = value;
  // 速さは 0 より大きい数でないと、CPU を走らせられない
  if (!isNonNegativeNumber(wpm) || wpm === 0 || !isNonNegativeNumber(reactionMs)) {
    return null;
  }
  if (kind === "fixed" && isCpuSpeedId(speed)) {
    return { kind, speed, wpm, reactionMs };
  }
  if (kind === "growing") {
    return { kind, wpm, reactionMs };
  }
  return null;
}

function parseMisses(value: unknown): SessionMiss[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const misses: SessionMiss[] = [];
  for (const item of value) {
    if (!isObject(item) || typeof item.expected !== "string" || typeof item.pressed !== "string") {
      return null;
    }
    misses.push({ expected: item.expected, pressed: item.pressed });
  }
  return misses;
}

/**
 * 保存場所から読んだ値を、SessionRecord として確かめる。形が合わなければ null。
 * ブラウザのデータは、手で書き換えられたり、途中で壊れたりすることがある。
 * 壊れた1件のためにアプリを止めず、その1件だけを外せるよう、投げずに null を返す
 */
export function parseSessionRecord(value: unknown): SessionRecord | null {
  if (!isObject(value)) {
    return null;
  }
  const { version, id, language, topicId, playedAt, durationMs, reactionMs, firstKeyCorrect, correctKeys } = value;
  if (
    version !== 1 ||
    typeof id !== "string" ||
    !isLanguage(language) ||
    typeof topicId !== "string" ||
    !isNonNegativeNumber(playedAt) ||
    !isNonNegativeNumber(durationMs) ||
    !isNonNegativeNumber(reactionMs) ||
    typeof firstKeyCorrect !== "boolean" ||
    !isNonNegativeNumber(correctKeys) ||
    !Number.isInteger(correctKeys)
  ) {
    return null;
  }
  // 最初のキーは、打ち切るより前（か同時）にしか押せない
  if (reactionMs > durationMs) {
    return null;
  }
  const cpu = parseCpu(value.cpu);
  const misses = parseMisses(value.misses);
  if (cpu === null || misses === null) {
    return null;
  }
  return {
    version,
    id,
    language,
    topicId,
    cpu,
    playedAt,
    durationMs,
    reactionMs,
    firstKeyCorrect,
    correctKeys,
    misses,
  };
}

/**
 * 打つ速さ（WPM）。「最初に押したキーから打ち切りまで」に、正しく打ったキーの数で測る。
 * 最初に押したキーが正しかったときは、そのキーを数えない（1 を引く）。
 * 時間を測り始めた瞬間に押したキーで、それを打つまでの時間は測った時間に入っていないため（植木算と同じ）。
 * 最初のキーがミスだったときは、正しいキーは全部測り始めた後に打っているので、引かない（おぐこう確定 2026-10-23）。
 * 測れない（数えるキーが 0、時間が 0）ときは null
 */
export function typingWpm(record: SessionRecord): number | null {
  const typingMs = record.durationMs - record.reactionMs;
  const countedKeys = record.correctKeys - (record.firstKeyCorrect ? 1 : 0);
  if (!(typingMs > 0) || countedKeys <= 0) {
    return null;
  }
  // ÷5 ÷(ミリ秒/60,000) と何回も割ると小数の誤差がたまり、52.5 が 52.4999… になって丸めがずれる。
  // 先に掛けてから、最後に1回だけ割る
  return (countedKeys * MS_PER_MINUTE) / (KEYS_PER_WORD * typingMs);
}
