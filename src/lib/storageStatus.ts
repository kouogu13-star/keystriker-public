// ブラウザ内への保存・読み込みがうまくいったかを、画面の「保存できない」の注意に結び付ける。
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

import { SessionStorageError } from "./localSessionRepository";

/** 保存・読み込みの結果 */
export type StorageResult = "succeeded" | "storageError" | "unexpectedError";

/**
 * 結果を受けて、「保存できない」の注意を出すかどうか。
 * - 成功したら消す。一度失敗しても、その後保存できるようになったら（容量が空いたなど）、注意を残さないため
 * - 保存できない失敗（SessionStorageError）なら出す
 * - 想定外のエラーは、保存できるかどうかとは関係がないので、今の表示を変えない
 */
export function nextStorageFailed(current: boolean, result: StorageResult): boolean {
  switch (result) {
    case "succeeded":
      return false;
    case "storageError":
      return true;
    case "unexpectedError":
      return current;
  }
}

/**
 * 保存・読み込みで起きたエラーを分ける。
 * ブラウザが保存を許さない失敗（SessionStorageError）と、それ以外の想定外のエラー（作りのバグなど）
 */
export function classifyStorageError(error: unknown): Exclude<StorageResult, "succeeded"> {
  return error instanceof SessionStorageError ? "storageError" : "unexpectedError";
}
