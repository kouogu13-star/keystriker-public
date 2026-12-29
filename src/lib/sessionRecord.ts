// 保存した1回分の記録（SessionRecord）を読むための関数たち。
// - parseSessionRecord: 保存場所から読んだ値が、正しい形かを1件ずつ確かめる
// - typingWpm: 「最初に押したキーから打ち切りまで」の打つ速さ（WPM）
// - buildSessionRecord: 打ち切ったときの値と打鍵ログから、保存する1回分を作る
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

import type {
  GameMode,
  KeystrokeLog,
  Language,
  SessionCpu,
  SessionMiss,
  SessionRecord,
  SessionRecordV2,
  SessionResult,
} from "@/types/typing";
import type { CpuPace } from "./cpuRival";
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

/** 押すべきキーごとの回数（版2）。キーは文字、値は 0 以上の整数 */
function parseExpectedCounts(value: unknown): Record<string, number> | null {
  if (!isObject(value)) {
    return null;
  }
  const counts: Record<string, number> = {};
  for (const [key, count] of Object.entries(value)) {
    if (!isNonNegativeNumber(count) || !Number.isInteger(count)) {
      return null;
    }
    counts[key] = count;
  }
  return counts;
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

/** 勝敗（2026-12-29〜）。無い・読めない値なら undefined（記録そのものは捨てない） */
function parseResult(value: unknown): SessionResult | undefined {
  if (!isObject(value)) {
    return undefined;
  }
  const { outcome, gapTenths } = value;
  if ((outcome !== "win" && outcome !== "lose" && outcome !== "draw") || !isNonNegativeNumber(gapTenths) || !Number.isInteger(gapTenths)) {
    return undefined;
  }
  return { outcome, gapTenths };
}

/** このアプリが書く記録の、いちばん新しい形の版 */
export const LATEST_SESSION_VERSION = 2;

/**
 * このアプリより新しい版が書いた記録らしいか（version が今の版より大きい整数）。
 * 古い版のページ（開いたままのタブなど）は中身を読めないが、保存のときに消さずに残すために使う
 */
export function isNewerSessionRecord(value: unknown): boolean {
  if (!isObject(value)) {
    return false;
  }
  const { version } = value;
  return typeof version === "number" && Number.isInteger(version) && version > LATEST_SESSION_VERSION;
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
    (version !== 1 && version !== 2) ||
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
  // 試合の種類（2026-11-23〜）。BATTLE RACE の回だけ持つ。無い・読めない値なら通常レースとして扱い、記録は捨てない
  // （打つ速さや正確さは、試合の種類によらず使えるため）
  const mode = value.mode === "battle" ? { mode: "battle" as const } : {};
  const result = parseResult(value.result);
  const base = { id, language, topicId, cpu, playedAt, durationMs, reactionMs, firstKeyCorrect, correctKeys, misses, ...mode, ...(result === undefined ? {} : { result }) };
  if (version === 1) {
    return { version, ...base };
  }
  // 版2は、押すべきキーごとの回数も確かめる
  const expectedCounts = parseExpectedCounts(value.expectedCounts);
  if (expectedCounts === null) {
    return null;
  }
  return { version, ...base, expectedCounts };
}

/** 打つ速さを出すのに使う値。保存した記録（SessionRecord）は、そのまま渡せる */
export type TypingSpeedInput = Pick<SessionRecord, "durationMs" | "reactionMs" | "correctKeys" | "firstKeyCorrect">;

/**
 * 打つ速さ（WPM）。「最初に押したキーから打ち切りまで」に、正しく打ったキーの数で測る。
 * 最初に押したキーが正しかったときは、そのキーを数えない（1 を引く）。
 * 時間を測り始めた瞬間に押したキーで、それを打つまでの時間は測った時間に入っていないため（植木算と同じ）。
 * 最初のキーがミスだったときは、正しいキーは全部測り始めた後に打っているので、引かない（おぐこう確定 2026-10-23）。
 * 測れない（数えるキーが 0、時間が 0）ときは null。
 * 結果の欄の WPM（stats.ts）も、成長する CPU の速さ（growingCpu.ts）も、この関数で出す。同じ物差しで見比べられるようにするため
 */
export function typingWpm(record: TypingSpeedInput): number | null {
  const typingMs = record.durationMs - record.reactionMs;
  const countedKeys = record.correctKeys - (record.firstKeyCorrect ? 1 : 0);
  if (!(typingMs > 0) || countedKeys <= 0) {
    return null;
  }
  // ÷5 ÷(ミリ秒/60,000) と何回も割ると小数の誤差がたまり、52.5 が 52.4999… になって丸めがずれる。
  // 先に掛けてから、最後に1回だけ割る
  return (countedKeys * MS_PER_MINUTE) / (KEYS_PER_WORD * typingMs);
}

/** 打ち切ったときに、盤面が渡す値（時間は performance.now の時計で測ったミリ秒） */
export interface FinishedPlay {
  /** カウントダウンの 0 から打ち切りまで */
  readonly durationMs: number;
  /** カウントダウンの 0 から、最初に押したキーまで */
  readonly reactionMs: number;
  /** その回の打鍵ログ（判定に回したキーだけ。カウントダウン中のキーは入っていない） */
  readonly logs: readonly KeystrokeLog[];
  /** CPU との勝敗と差 */
  readonly result?: SessionResult;
  /** 実際に走った CPU の動き方。試合の途中で速さを決めた回（calibration.ts）は、盤面にしか分からないため */
  readonly cpuPace?: CpuPace;
}

/** 記録に添える、盤面の外で決まる値 */
export interface SessionContext {
  readonly id: string;
  readonly language: Language;
  readonly topicId: string;
  readonly cpu: SessionCpu;
  /** いつ打ったか（Date.now、打ち切った時刻） */
  readonly playedAt: number;
  /** 試合の種類。BATTLE RACE のときだけ記録に残す（通常レースの記録の形は、今までと変えない） */
  readonly mode?: GameMode;
}

/** 打ち切ったときの値と打鍵ログから、保存する1回分を作る */
export function buildSessionRecord(play: FinishedPlay, context: SessionContext): SessionRecordV2 {
  const misses: SessionMiss[] = play.logs
    .filter((log) => !log.isCorrect)
    .map((log) => ({ expected: log.expectedKey, pressed: log.pressedKey }));
  // 押すべきキーごとの回数。ミスした回も「押すべきだった回」に数える（苦手キーのミス率の分母）
  const expectedCounts: Record<string, number> = {};
  for (const log of play.logs) {
    expectedCounts[log.expectedKey] = (expectedCounts[log.expectedKey] ?? 0) + 1;
  }
  return {
    version: LATEST_SESSION_VERSION,
    id: context.id,
    language: context.language,
    topicId: context.topicId,
    cpu: context.cpu,
    playedAt: context.playedAt,
    durationMs: play.durationMs,
    reactionMs: play.reactionMs,
    // 打ち切っているので、ログは必ず1件以上ある。万一空なら「正しくなかった」扱いにして、1 を引かない
    firstKeyCorrect: play.logs[0]?.isCorrect ?? false,
    correctKeys: play.logs.length - misses.length,
    misses,
    expectedCounts,
    ...(context.mode === "battle" ? { mode: "battle" as const } : {}),
    ...(play.result === undefined ? {} : { result: play.result }),
  };
}

/**
 * 記録の id を作る。ふつうはブラウザの crypto.randomUUID（重ならない番号）を使う。
 * これは https か localhost でしか使えないので、無いとき（LAN 内の別の PC から開いたときなど）は、
 * 時刻と乱数から作る（この用途なら重なる心配はほぼない）
 */
export function createSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
