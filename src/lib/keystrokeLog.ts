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
