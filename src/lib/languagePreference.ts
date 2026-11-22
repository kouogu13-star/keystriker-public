// 打つ言葉（日本語 / 英語）の選択を、このブラウザに覚えておく（2026-11-18）。
// 次に開いたときに、前に選んだ言葉から始められるようにするだけの、軽い便利さ。
// 読み書きのエラーの扱いは sound.ts と同じ: ブラウザが保存を許さないとき（DOMException）は起きうるので何もしない。
// それ以外は作りの間違いなので、握りつぶさずコンソールに残す（言葉の設定のために画面全体を止めない）。

import type { Language } from "../types/typing";

export const LANGUAGE_STORAGE_KEY = "typing-game/language/v1";
export const DEFAULT_LANGUAGE: Language = "ja";

type PreferenceStorage = Pick<Storage, "getItem" | "setItem">;

function handlePreferenceError(error: unknown): void {
  if (error instanceof DOMException) {
    return;
  }
  console.error("打つ言葉の設定の読み書きで、想定外のエラーが起きた", error);
}

/** 保存してある言葉。無い・読めない・知らない値なら日本語 */
export function readLanguage(getStorage: () => PreferenceStorage): Language {
  try {
    const value = getStorage().getItem(LANGUAGE_STORAGE_KEY);
    return value === "ja" || value === "en" ? value : DEFAULT_LANGUAGE;
  } catch (error: unknown) {
    // 読めないときは、日本語で始める
    handlePreferenceError(error);
    return DEFAULT_LANGUAGE;
  }
}

/** 言葉を保存する。保存できなくても、この画面を開いている間は選んだ言葉で遊べる */
export function writeLanguage(getStorage: () => PreferenceStorage, language: Language): void {
  try {
    getStorage().setItem(LANGUAGE_STORAGE_KEY, language);
  } catch (error: unknown) {
    handlePreferenceError(error);
  }
}

// ここから下は、画面（React の useSyncExternalStore）から使う窓口。sound.ts の効果音の設定と同じ作り。
// 最初に聞かれたときに1回だけ読み、選び直したら覚えて、知らせる

let current: Language | null = null;
const listeners = new Set<() => void>();

function browserStorage(): PreferenceStorage {
  return window.localStorage;
}

/** いまの言葉（ブラウザ用）。最初に聞かれたときに、覚えている言葉を読む */
export function getLanguage(): Language {
  if (current === null) {
    current = typeof window === "undefined" ? DEFAULT_LANGUAGE : readLanguage(browserStorage);
  }
  return current;
}

/** サーバーで画面を作るときの言葉。いつも日本語（ブラウザで読み直して、選んだ言葉に変わる） */
export function getServerLanguage(): Language {
  return DEFAULT_LANGUAGE;
}

/** 言葉を選び直して覚え、知らせる */
export function setLanguage(next: Language): void {
  current = next;
  if (typeof window !== "undefined") {
    writeLanguage(browserStorage, next);
  }
  for (const listener of listeners) {
    listener();
  }
}

/** 言葉が変わったときに知らせてもらう。返り値で解除する */
export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
