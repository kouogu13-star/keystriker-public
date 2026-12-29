// 効果音。音のファイルは使わず、ブラウザの音の機能（Web Audio API）でその場で作って鳴らす。
// ライブラリも素材のファイルも要らず、読み込みの待ちも無い（おぐこう了承 2026-11-01）。
// 音を消す設定は、この端末の中だけ（localStorage）に覚える。保存できない環境でも、鳴らす・消すは動く。

import type { RaceOutcome } from "./raceResult";

/** 鳴らす音の種類 */
export type SoundName = "key" | "miss" | "word" | "stun" | "go" | "win" | "draw" | "lose" | "attack" | "guard" | "rush";

/** 1つの音の作り方。音の高さ（Hz）を順に鳴らす */
interface Tone {
  /** 波の形。square はゲームっぽい硬い音、triangle はやわらかい音 */
  readonly wave: OscillatorType;
  /** 鳴らす高さ（Hz）の並び。1つずつ step 秒ごとに鳴らす */
  readonly notes: readonly number[];
  /** 1音の長さ（秒） */
  readonly step: number;
  /** 音の大きさ（0〜1）。耳に痛くないよう小さめ */
  readonly volume: number;
}

/** 音の一覧。「どの場面でどの音か」をここにまとめる（テストで、全部の音がそろっているかを確かめる） */
export const TONES: Record<SoundName, Tone> = {
  // 正しく打った: 短く高い音
  key: { wave: "square", notes: [1320], step: 0.025, volume: 0.04 },
  // ミス: 低い濁った音
  miss: { wave: "sawtooth", notes: [150, 110], step: 0.06, volume: 0.08 },
  // 1語打ち切った: 上がる2音
  word: { wave: "triangle", notes: [880, 1320], step: 0.05, volume: 0.12 },
  // CPU がひるんだ: 下がる電子音
  stun: { wave: "square", notes: [1600, 900, 500], step: 0.035, volume: 0.07 },
  // カウントダウンの 0（スタート！）
  go: { wave: "triangle", notes: [1046], step: 0.18, volume: 0.14 },
  // 勝った: 上がる和音のファンファーレ
  win: { wave: "triangle", notes: [523, 659, 784, 1046], step: 0.1, volume: 0.15 },
  // 引き分け: 同じ高さの2音。上がりも下がりもしないので、勝ちとも負けとも聞こえない（2026-12-29。前は負けの音が鳴っていた）
  draw: { wave: "triangle", notes: [659, 659], step: 0.14, volume: 0.13 },
  // 負けた: 下がる2音（暗くしすぎない）
  lose: { wave: "triangle", notes: [523, 392], step: 0.16, volume: 0.13 },
  // BATTLE RACE のコンボ攻撃が出た: 上がって叩きつける電子音（ひるみの音より強く、長め）
  attack: { wave: "square", notes: [660, 990, 1480, 700], step: 0.045, volume: 0.09 },
  // BATTLE RACE のガード成功: 明るい上がる2音
  guard: { wave: "triangle", notes: [988, 1568], step: 0.08, volume: 0.13 },
  // BATTLE RACE のガード失敗（CPU が加速する）: 低く上がっていく警告の音
  rush: { wave: "sawtooth", notes: [220, 330, 440], step: 0.06, volume: 0.08 },
};

/** 勝敗ごとの結果の音。全部の勝敗を1つずつ書き、画面の結果と音が食い違わないようにする */
export function resultSoundOf(outcome: RaceOutcome): "win" | "draw" | "lose" {
  const sounds: Record<RaceOutcome, "win" | "draw" | "lose"> = {
    win: "win",
    draw: "draw",
    loseClose: "lose",
    loseFar: "lose",
  };
  return sounds[outcome];
}

/** 打鍵音を1段上げるのに要る、ミスなしで続けて打った数 */
export const KEY_PITCH_STREAK = 8;
/** 打鍵音の上がり方（半音の数）。ドレミファソと上がり、そこで止まる。高くしすぎると耳に痛いので5度まで */
const KEY_PITCH_SEMITONES: readonly number[] = [0, 2, 4, 5, 7];

/**
 * ミスなしで続けて打つほど、打鍵音を少しずつ高くする倍率（2026-12-29）。ミスしたら元の高さに戻る。
 * ずっと同じ高さだと、調子よく打てていることが耳から伝わらないため。音量と長さは変えない
 * @param streak いま打ったキーを入れて、ミスなしで続いている数
 */
export function keyPitchRate(streak: number): number {
  const step = Math.min(KEY_PITCH_SEMITONES.length - 1, Math.max(0, Math.floor(streak / KEY_PITCH_STREAK)));
  return 2 ** ((KEY_PITCH_SEMITONES[step] ?? 0) / 12);
}

const MUTED_KEY = "keystriker/muted";

let muted: boolean | null = null;
const listeners = new Set<() => void>();
let context: AudioContext | null = null;
/**
 * 音の準備（AudioContext）に1回失敗したら、この画面を開いている間は音なしで続ける。
 * 覚えておかないと、キーを押すたびに作り直しを試みて、そのたびに例外が出る（2026-12-11 Claude Code のレビュー）
 */
let unavailable = false;

/**
 * 設定の読み書きで起きたエラーを受ける。
 * ブラウザが保存を許さないとき（シークレットウィンドウの設定、容量いっぱい、保存のブロック）は DOMException が来る。
 * これは起きうることなので、何もしない（鳴らす・消すは、この画面を開いている間は動く）。
 * それ以外は作りの間違いなので、握りつぶさずコンソールに残す。
 * 投げ直さないのは、音の設定のために画面全体を止めないため（TypingGame の想定外のエラーの扱いと同じ）
 */
function handleSettingError(error: unknown): void {
  if (error instanceof DOMException) {
    return;
  }
  console.error("効果音の設定の読み書きで、想定外のエラーが起きた", error);
}

/** 音を消しているか。最初に聞かれたときに、覚えている設定を読む（読めなければ「鳴らす」） */
export function isMuted(): boolean {
  if (muted === null) {
    try {
      muted = typeof localStorage !== "undefined" && localStorage.getItem(MUTED_KEY) === "1";
    } catch (error: unknown) {
      // 読めないときは、鳴らす設定で始める
      muted = false;
      handleSettingError(error);
    }
  }
  return muted;
}

/** 音を消す・鳴らすを切り替えて、覚えておく */
export function setMuted(next: boolean): void {
  muted = next;
  try {
    // 保存場所が無い環境（サーバーやテスト）では、覚えずに切り替えだけ行う
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(MUTED_KEY, next ? "1" : "0");
    }
  } catch (error: unknown) {
    // 保存できなくても、この画面を開いている間は切り替えが効く
    handleSettingError(error);
  }
  for (const listener of listeners) {
    listener();
  }
  // 音をオンにした操作（クリック）の中で、音の準備も済ませる。
  // 音を消してスタートした後にオンにすると、最初の音（0 の瞬間）で準備が走り、固まるため（2026-12-09 Claude Code のレビュー）
  if (!next) {
    prepareSound();
  }
}

/** 設定が変わったときに知らせてもらう（React の useSyncExternalStore 用）。返り値で解除する */
export function subscribeMuted(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** サーバーで画面を作るときは、音の設定を読めないので「鳴らす」として描く */
export function isMutedOnServer(): boolean {
  return false;
}

/**
 * 音を鳴らす準備（AudioContext）を、必要になったときに1回だけ作る。
 * ブラウザは、人の操作（クリックやキー）より前に音を鳴らすことを止めるので、最初の操作の中で作られるようにする
 */
function getContext(): AudioContext | null {
  if (unavailable || typeof window === "undefined" || typeof window.AudioContext !== "function") {
    return null;
  }
  if (context === null) {
    try {
      context = new window.AudioContext();
    } catch (error: unknown) {
      // ブラウザの設定や、作れる数の上限で、作れないことがある。音はおまけなので、ゲームは止めない。
      // 理由は握りつぶさずにコンソールに1回だけ残す
      unavailable = true;
      console.error("効果音の準備（AudioContext）に失敗した。音なしで続ける", error);
      return null;
    }
  }
  if (context.state === "suspended") {
    void context.resume();
  }
  return context;
}

/**
 * 音を鳴らす準備（AudioContext）だけを、先に済ませる。スタートを押したときに呼ぶ。
 * AudioContext を作るのは重く、測ると 0.26秒ほど画面が止まった（2026-12-05）。
 * 前は最初の音（0 の瞬間の「スタート！」）で作っていたので、打ち始める瞬間に固まり、
 * 「スタート！」の表示も遅れていた。スタートを押した操作の中で作れば、ブラウザにも止められない
 */
export function prepareSound(): void {
  if (isMuted()) {
    return;
  }
  // 失敗しても投げない（getContext の中で受けて、音なしにする）。スタートの操作の中で呼ぶので、投げると試合が始まらなくなる
  getContext();
}

/**
 * 音を鳴らす。消している設定のとき、音が使えない環境のときは何もしない（ゲームは止めない）。
 * キーの判定の途中（次の語へ進む・打ち切る）で呼ばれるので、ここで投げると画面が更新されずに試合が詰む。だから決して投げない
 * @param pitchRate 高さの倍率。1 なら一覧のとおり
 */
export function playSound(name: SoundName, pitchRate = 1): void {
  if (isMuted()) {
    return;
  }
  const audio = getContext();
  if (audio === null) {
    return;
  }
  try {
    scheduleTone(audio, TONES[name], pitchRate);
  } catch (error: unknown) {
    // 音を組み立てる途中の失敗（閉じられた AudioContext など）。この1回の音だけあきらめる
    console.error("効果音を鳴らせなかった", error);
  }
}

/** 1つの音を、高さごとに順に鳴らす予定を入れる */
function scheduleTone(audio: AudioContext, tone: Tone, pitchRate: number): void {
  const start = audio.currentTime;
  tone.notes.forEach((frequency, index) => {
    const at = start + index * tone.step;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = tone.wave;
    oscillator.frequency.setValueAtTime(frequency * pitchRate, at);
    // 鳴り始めと終わりで音量をなめらかに変え、「プチッ」という雑音を防ぐ
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(tone.volume, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + tone.step * 1.6);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + tone.step * 1.7);
  });
}
