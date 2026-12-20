// BATTLE RACE のルールの窓を、もう見たかどうか（2026-12-20）。
// おぐこうが遊んで「どうやって攻撃されているのかが分からない」。初めて BATTLE RACE を選んだときだけ、ルールを窓で出す。
// 見たかどうかはこのブラウザ（localStorage）に残す。読めないときは「まだ見ていない」として、毎回出す（出ないより害が小さい）。
// 読み書きのエラーの扱いは languagePreference.ts と同じ: ブラウザが保存を許さないとき（DOMException）は起きうるので何もしない。
// それ以外は作りの間違いなので、握りつぶさずコンソールに残す（ルールの窓のために画面全体を止めない）。

/** localStorage のキー。中身の意味を変えたら v2 にする */
export const BATTLE_RULES_SEEN_KEY = "keystriker/battle-rules-seen/v1";

type SeenStorage = Pick<Storage, "getItem" | "setItem">;

function handleSeenError(error: unknown): void {
  if (error instanceof DOMException) {
    return;
  }
  console.error("BATTLE RACE のルールを見たかどうかの読み書きで、想定外のエラーが起きた", error);
}

/** もう見たか。無い・読めないなら false */
export function hasSeenBattleRules(getStorage: () => SeenStorage): boolean {
  try {
    return getStorage().getItem(BATTLE_RULES_SEEN_KEY) === "1";
  } catch (error: unknown) {
    handleSeenError(error);
    return false;
  }
}

/** 見たことを残す。残せなくても、次にまた窓が出るだけ */
export function markBattleRulesSeen(getStorage: () => SeenStorage): void {
  try {
    getStorage().setItem(BATTLE_RULES_SEEN_KEY, "1");
  } catch (error: unknown) {
    handleSeenError(error);
  }
}

/** ブラウザの localStorage（画面から使う）。触るだけで例外になるブラウザもあるので、呼ぶのは上の try の中だけ */
export function browserStorage(): SeenStorage {
  return window.localStorage;
}
