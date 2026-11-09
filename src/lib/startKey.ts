// スタート画面で、押されたキーで試合を始めるかを決める（2026-11-09 おぐこう確定）。
// キーボードをつないだタブレットでは、速さのカードをタップするとフォーカスがカードに移り、
// スタートボタンはタップでは押せない（指で操作する端末向けの CSS）ので、試合を始める手段が無くなっていた
// （Claude Code のレビュー 8a13b55）。そこで、スタート画面にいる間は、どこにフォーカスがあっても Enter で始める。
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

/** 判定に使う、キーの情報だけを取り出した形（KeyboardEvent をそのまま渡せる） */
export interface StartKeyInput {
  readonly key: string;
  readonly repeat: boolean;
  readonly isComposing: boolean;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  /** フォーカスがボタン（またはその中）にあるか。ボタンの Enter は、ボタン自身の動き（音のオンオフなど）を優先する */
  readonly onButton: boolean;
}

export function shouldStartOnKey(input: StartKeyInput): boolean {
  if (input.key !== "Enter") {
    return false;
  }
  // 押しっぱなしの連打と、日本語入力の確定の Enter では始めない
  if (input.repeat || input.isComposing) {
    return false;
  }
  // Ctrl+Enter などの組み合わせは、ブラウザやほかの操作に任せる
  if (input.altKey || input.ctrlKey || input.metaKey || input.shiftKey) {
    return false;
  }
  // スタートボタン自身や SOUND のボタンの上では、ボタンがもともと Enter で動くので、ここでは始めない（二重に始めないため）
  return !input.onButton;
}
