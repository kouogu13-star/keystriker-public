// 記録をブラウザ内（localStorage）に保存する、SessionRepository（保存の窓口）の実装。
// - 1つのキーの下に、記録の配列を JSON（文字の形）で入れる。古い順に並べ、上限を超えたら古いものから消す
// - 読むときは1件ずつ形を確かめ、壊れた記録は外す。全体が読めない（JSON が壊れている）ときは、0件として扱う
// - ブラウザが保存を許さない（シークレットウィンドウの設定、容量いっぱい、保存のブロック）ときは、
//   SessionStorageError を投げる。呼ぶ側はそれを見て「保存できない」と伝え、遊ぶのは続けられるようにする
// localStorage そのものは引数で受け取る。テストでは、メモリ上の偽物を渡して確かめる（設定ファイルを足さずに済む）

import type { SessionRecord, SessionRepository } from "@/types/typing";
import { isNewerSessionRecord, parseSessionRecord } from "./sessionRecord";

/** 保存に使うキー。最後の v1 は形の版。形を大きく変えるときは、別のキーにして古いものと混ぜない */
export const SESSION_STORAGE_KEY = "typing-game/sessions/v1";
/** 残しておく記録の数の上限（1件 200バイトほどなので、1000件でも約 0.2MB） */
export const MAX_SAVED_SESSIONS = 1000;

/** 使うのは読み書きの2つだけ。ブラウザの localStorage は、この形をそのまま満たす */
export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

/** ブラウザ内に読み書きできないとき */
export class SessionStorageError extends Error {
  /** もとになったエラー（ブラウザが投げたもの） */
  readonly reason: unknown;

  constructor(action: "read" | "write", reason: unknown) {
    super(action === "read" ? "記録を読み込めない" : "記録を保存できない");
    this.name = "SessionStorageError";
    this.reason = reason;
  }
}

export class LocalSessionRepository implements SessionRepository {
  private readonly getStorage: () => KeyValueStorage;
  private readonly maxRecords: number;

  /**
   * @param getStorage 保存場所を返す関数。使うときに初めて呼ぶ
   *   （window.localStorage は、触っただけで例外になるブラウザ設定があるため、作るときには触らない）
   * @param maxRecords 残す記録の数の上限（テストで小さくするため）
   */
  constructor(getStorage: () => KeyValueStorage, maxRecords: number = MAX_SAVED_SESSIONS) {
    this.getStorage = getStorage;
    this.maxRecords = maxRecords;
  }

  async findAll(): Promise<readonly SessionRecord[]> {
    return this.readItems()
      .map((item: unknown) => parseSessionRecord(item))
      .filter((record): record is SessionRecord => record !== null);
  }

  async save(session: SessionRecord): Promise<void> {
    // 読める記録に加えて、新しい版が書いた記録も残す（この版では読めないだけで、壊れてはいないため）。
    // 前は読める記録だけで書き戻していたので、古い版のタブで1回保存すると、新しい版の記録が消えた（2026-12-11 Claude Code のレビュー）。
    // 形の壊れた記録は、これまでどおり外す
    const kept = this.readItems().filter((item: unknown) => parseSessionRecord(item) !== null || isNewerSessionRecord(item));
    const next = [...kept, session].slice(-this.maxRecords);
    const text = JSON.stringify(next);
    try {
      this.getStorage().setItem(SESSION_STORAGE_KEY, text);
    } catch (error: unknown) {
      throw new SessionStorageError("write", error);
    }
  }

  /** 保存場所の配列を、中身を確かめる前の形で返す。読めない・配列でないときは空 */
  private readItems(): unknown[] {
    let text: string | null;
    try {
      text = this.getStorage().getItem(SESSION_STORAGE_KEY);
    } catch (error: unknown) {
      throw new SessionStorageError("read", error);
    }
    if (text === null) {
      return [];
    }
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (error: unknown) {
      if (error instanceof SyntaxError) {
        // JSON として読めない（途中で壊れた・手で書き換えられた）。中身は取り出せないので、0件として扱う。
        // アプリは止めない。次に保存したとき、読める記録だけで上書きされる
        return [];
      }
      throw error;
    }
    if (!Array.isArray(value)) {
      return [];
    }
    return value;
  }
}

/** ブラウザの localStorage を使う窓口。window.localStorage に触れたときの例外も SessionStorageError にする */
export function createBrowserSessionRepository(): LocalSessionRepository {
  return new LocalSessionRepository(() => {
    try {
      return window.localStorage;
    } catch (error: unknown) {
      throw new SessionStorageError("read", error);
    }
  });
}
