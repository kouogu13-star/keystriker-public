// 打鍵ログ（KeystrokeLog）を作る小さな関数たち。
// 画面から切り離しておくと、時刻の計算などを単体テストで確かめられる。

import type { KeystrokeLog } from "@/types/typing";

/**
 * 判定に回すキーかどうか。
 * "Shift" "Enter" "Backspace" のような名前付きのキーは、event.key が2文字以上になる。
 * これらをエンジンに渡すと「ミス」になってしまうので、画面側で先に外す。
 * 日本語入力（IME）中の "Process" なども、ここで外れる。
 */
export function isTypingKey(key: string): boolean {
  // Array.from で数えるのは、絵文字などのサロゲートペア（2つで1文字の文字）を1文字と数えるため
  return Array.from(key).length === 1;
}

/**
 * キー入力の情報のうち、判定するかどうかを決めるのに使う分だけ。
 * ブラウザの KeyboardEvent はそのまま渡せる（同じ名前の項目を持っているため）。
 * テストでは、この形のふつうのオブジェクトを作って渡せばよい。
 */
export interface KeyInputLike {
  readonly key: string;
  /** 押しっぱなしで、同じキーが自動で繰り返し送られているか */
  readonly repeat: boolean;
  /** 日本語入力（IME）で、変換中の文字を打っている最中か */
  readonly isComposing: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

/**
 * このキーを、判定と打鍵ログの記録の対象にするか。false なら、判定にも記録にもミスにも数えない。
 * - 名前付きのキー（Shift、Backspace、Enter、CapsLock、Tab など）は外す
 * - 押しっぱなしの連続（repeat）は外す。キーを押したままにしただけで、ミスが何十回も数えられるのを防ぐ
 * - IME の入力中（isComposing）は外す。打った文字がブラウザではなく IME に渡っているため
 * - Ctrl・Cmd・Alt と一緒に押したキーは外す。ショートカット（Ctrl+C など）を邪魔しないため
 */
export function shouldJudgeKey(input: KeyInputLike): boolean {
  if (input.repeat || input.isComposing) {
    return false;
  }
  if (input.ctrlKey || input.metaKey || input.altKey) {
    return false;
  }
  return isTypingKey(input.key);
}

/** ひらがな・カタカナ・全角の英数記号（IME を通さないと出ない文字）。半角の ¥ のような記号は含めない */
const JAPANESE_INPUT_CHAR = /[\u3000-\u30ff\uff00-\uffef]/;

/**
 * 日本語入力（IME）がオンのまま押されたキーか。
 * IME がオンだと、ブラウザはキーの文字の代わりに "Process" という名前を渡す（Chrome・Edge・Firefox）か、
 * 変換中の印（isComposing）を立てる（Safari など）。環境によっては、かなや全角の文字がそのまま届く。
 * どれも、打った人は正しいキーを押しているつもりなので、ミスにも数えない。
 * 黙って外すだけだと、打っても何も起きず理由が分からないので、これで見分けて、画面に「IME がオン」と出す
 */
export function isImeKey(input: Pick<KeyInputLike, "key" | "isComposing">): boolean {
  return input.isComposing || input.key === "Process" || JAPANESE_INPUT_CHAR.test(input.key);
}

/**
 * 打鍵ログに残す「押すべきだったキー」を決める（2026-11-13 おぐこう確定）。
 * - 正しく押したとき: 実際に押したキー。shi・chi・tsu・fu・ji のような別の打ち方で打つ人は、
 *   エンジンが示す基本の打ち方のキー（si の i など）と、実際に正しく押したキー（shi の h）が違う。
 *   基本の打ち方のキーで数えると、i・u などの「打った回数」が実際より多く、h・c・f・j は数えられず、
 *   苦手キー（weakKeys.ts）が、その人には正しく出なかった（Claude Code のレビュー 84549a2 で「中」）
 * - ミスしたとき: その時点で次に押すべきキー（基本の打ち方）。どの打ち方のつもりだったかは分からないため。
 *   試合を打ち切った後に、attributeMissesToNextCorrectKey で、そのあと正しく押したキーに直す
 * @param peekedKey 押す直前の peekExpectedKey()
 * @param pressedKey 実際に押したキー（event.key）
 * @param isCorrect 正しかったか
 */
export function loggedExpectedKey(peekedKey: string, pressedKey: string, isCorrect: boolean): string {
  // エンジンは大文字を小文字として判定するので、記録も小文字にそろえる
  // 英語の大文字（"A"）も、押す場所で数えるので小文字で残す（日本語エンジンの peekedKey は、もともと小文字）
  return isCorrect ? pressedKey.toLowerCase() : peekedKey.toLowerCase();
}

/**
 * 試合を打ち切った後に、ミスの「押すべきだったキー」を、そのあと同じ場所で正しく押したキーに直す（2026-11-13）。
 * ミスした瞬間は、どの打ち方のつもりだったか分からないので、loggedExpectedKey は基本の打ち方のキー（si の i）を残す。
 * そのままだと、shi で打つ人が h のところでミスしても i のミスとして数えられ、苦手キーに h が出ずに i が出ていた
 * （「しししし」を毎回 h のところで j を押してから打ち直すと、苦手キーが i・ミス率 100% になった）。
 * ミスではエンジンは進まないので、ミスの後に正しく押したキーは、同じ場所で押すべきだったキー（その人の打ち方）。
 * そこで、続いたミスをまとめて、そのキーに直す。正しいキーのログと、後ろに正しいキーが無いミスは変えない。
 * 元の配列は変えず、新しい配列を返す（打鍵ログそのものの記録の仕方は変えない）
 * @param logs 1試合ぶんの打鍵ログ（押した順）
 */
export function attributeMissesToNextCorrectKey(logs: readonly KeystrokeLog[]): KeystrokeLog[] {
  const result = [...logs];
  let pendingMisses: number[] = [];
  result.forEach((log, index) => {
    if (!log.isCorrect) {
      pendingMisses.push(index);
      return;
    }
    for (const missIndex of pendingMisses) {
      const miss = result[missIndex];
      if (miss !== undefined) {
        result[missIndex] = { ...miss, expectedKey: log.expectedKey };
      }
    }
    pendingMisses = [];
  });
  return result;
}

export interface KeystrokeInput {
  /** 押すべきだったキー（押す直前の peekExpectedKey()） */
  readonly expectedKey: string;
  /** 実際に押されたキー */
  readonly pressedKey: string;
  /** 正解だったか */
  readonly isCorrect: boolean;
  /** 押した時刻（Unix時間のミリ秒。Date.now()） */
  readonly timestamp: number;
}

/**
 * 1打ぶんのログを作る。
 * @param input 押したキーの情報
 * @param previous 直前のログ。最初の1打なら null
 */
export function createKeystrokeLog(input: KeystrokeInput, previous: KeystrokeLog | null): KeystrokeLog {
  return {
    expectedKey: input.expectedKey,
    pressedKey: input.pressedKey,
    isCorrect: input.isCorrect,
    // PC の時計が戻された場合でも、マイナスの間隔にならないよう 0 で止める
    intervalMs: previous === null ? null : Math.max(0, input.timestamp - previous.timestamp),
    timestamp: input.timestamp,
  };
}
