/**
 * CapsLock（大文字固定）がオンのまま押されたキーか。
 * 英語モードは大文字と小文字を区別するので、CapsLock がオンだと、打った文字が全部大文字になって全部ミスになる。
 * 黙っていると理由が分からないので、これで見分けて、画面に案内を出す（IME のオン案内と同じ考え方）。
 * getModifierState が無い環境（古いブラウザなど）では、オンとは言わない（誤って警告を出さないため）
 */
export interface CapsLockInput {
  readonly getModifierState?: (key: string) => boolean;
}

export function isCapsLockOn(input: CapsLockInput): boolean {
  if (typeof input.getModifierState !== "function") {
    return false;
  }
  return input.getModifierState("CapsLock");
}
