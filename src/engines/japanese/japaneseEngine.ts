import type { BoardEngine, HandleKeyResult, Language } from "../../types/typing";
import { EmptyReadingError, EngineNotStartedError, UnsupportedCharacterError } from "./errors";
import { buildUnits, type KanaUnit } from "./units";

// 呼ぶ側が import しやすいように、エラーはここからも取り出せるようにしておく
export { EmptyReadingError, EngineNotStartedError, UnsupportedCharacterError };

/** 画面の進捗表示に使う、打ち具合 */
export interface JapaneseEngineProgress {
  /** 打ち切ったかなの数（きゃ は 2 と数える） */
  readonly completedKana: number;
  /** お題のかなの数 */
  readonly totalKana: number;
  /** いま打っているかなについて、打ちかけのローマ字（例: 「し」を "s" まで打った → "s"） */
  readonly typedInCurrentKana: string;
}

/**
 * 「いま、お題のどこまで打てているか」の1つの解釈。
 *
 * 解釈が1つに決まらないことがある。たとえば「かんこ」で n を打った時点では、
 *   (a)「ん」を n 1回で打ち終えた（次は k）
 *   (b)「ん」を nn で打っている最中（次は n）
 * のどちらもありえる。そこで、エンジンは解釈を複数同時に持ち、次のキーで合わなくなったものを捨てる。
 */
interface ParseState {
  /** 何番目の単位を打っているか */
  readonly unitIndex: number;
  /** その単位について、打ちかけのローマ字 */
  readonly typed: string;
  /**
   * 「っ」の重ね打ちの直後だけ入る。次の単位は、この文字で始まる打ち方に限る。
   * 例: kka の最初の k で「っ」を打ち終えたら、次の「か」は k で始まる ka に限る
   */
  readonly mustStart: string | null;
  /**
   * どの打ち方を選んできたかの記録（単位ごとの、候補の番号）。
   * 小さいほど基本の打ち方に近い。「次に押すべきキー」を決めるときに使う。
   */
  readonly rank: readonly number[];
}

/**
 * 画面に出す打ち方（次のキー・ローマ字の行）で優先する、ヘボン式の打ち方（2026-11-29）。
 * 判定はどの打ち方でも通る。CPU の進み方（basicStrokes.ts）も変えない。見せ方だけを、よく見かける形にする
 */
const HEPBURN = new Set([
  "shi", "chi", "tsu", "fu", "ji",
  "sha", "shu", "sho", "cha", "chu", "cho", "ja", "ju", "jo",
  "she", "che", "je",
]);

export interface JapaneseEngineOptions {
  /** 次に押すキーとローマ字の行で、ヘボン式（shi・tsu・ju など）を先に見せる。省略すると基本の打ち方（si・tu・zyu） */
  readonly preferHepburn?: boolean;
}

/** 「っ」の重ね打ちを、基本の打ち方より優先して扱うための番号 */
const DOUBLE_RANK = -1;

/** 重ね打ちできる文字。母音、n（んと区別がつかない）、x と l（小書き文字の印）は除く */
const DOUBLING_KEY = /^[bcdfghjkmpqrstvwyz]$/;

/** 重ね打ちのあとに続けてよい打ち方か。「tchi」のように、t のあとに ch が来るのも正しい */
function isAllowedAfterDouble(candidate: string, mustStart: string | null): boolean {
  if (mustStart === null) {
    return true;
  }
  return candidate.startsWith(mustStart) || (mustStart === "t" && candidate.startsWith("ch"));
}

function compareRank(a: readonly number[], b: readonly number[]): number {
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return a.length - b.length;
}

function stateId(state: ParseState): string {
  return `${state.unitIndex}|${state.typed}|${state.mustStart ?? ""}`;
}

/**
 * 日本語（ローマ字入力）の判定エンジン。画面には依存しない。
 *
 * 仕組み:
 *  1. お題の読み（ひらがな）を、打つ単位に分ける（units.ts）。「きゃ」は2文字で1単位、「ん」と「っ」は特別扱い。
 *  2. キーが押されたら、いま有効な解釈をすべて1つ進める。進められない解釈は捨てる。
 *  3. 1つも残らなければミス。どれかが最後まで進めば、打ち切り。
 */
export class JapaneseEngine implements BoardEngine {
  readonly language: Language = "ja";

  private units: readonly KanaUnit[] = [];
  private states: readonly ParseState[] = [];
  private started = false;
  private finished = false;
  private readonly preferHepburn: boolean;

  constructor(options: JapaneseEngineOptions = {}) {
    this.preferHepburn = options.preferHepburn === true;
  }

  /** 見せる打ち方を選ぶ。ヘボン式を優先するときは、合う候補の中のヘボン式、無ければ先頭 */
  private pickShown(candidates: readonly string[]): string | undefined {
    if (this.preferHepburn) {
      const hepburn = candidates.find((candidate) => HEPBURN.has(candidate));
      if (hepburn !== undefined) {
        return hepburn;
      }
    }
    return candidates[0];
  }

  /**
   * お題をセットして、最初の状態にする。
   * @param _text 画面に表示するお題。この判定では使わない
   * @param reading 打つ内容（ひらがな）
   * @throws EmptyReadingError 読みが空のとき
   * @throws UnsupportedCharacterError 対応していない文字が入っているとき
   */
  start(_text: string, reading: string): void {
    // すべて問題なく読めた後で、はじめて内部の状態を書き換える。
    // 途中で失敗しても、前の状態が壊れない。
    const units = buildUnits(reading);

    this.units = units;
    this.states = [{ unitIndex: 0, typed: "", mustStart: null, rank: [] }];
    this.started = true;
    this.finished = false;
  }

  /**
   * 1キー入力を判定する。
   * - 不正解のキーは状態を変えない（打ち直せる）。
   * - "Enter" や "Shift" のような複数文字のキー名は、判定の対象外（不正解として返すだけ）。
   * - 打ち切った後のキーは無視する（isCorrect は false、isFinished は true）。
   *   ミス数に数えたくなければ、呼ぶ側で isFinished を先に確認すること。
   * @throws EngineNotStartedError start() の前に呼んだとき
   */
  handleKey(key: string): HandleKeyResult {
    if (!this.started) {
      throw new EngineNotStartedError();
    }
    if (this.finished) {
      return { isCorrect: false, isFinished: true };
    }
    if (key.length !== 1) {
      return { isCorrect: false, isFinished: false };
    }

    const lowered = key.toLowerCase();
    // 同じ位置に着いた解釈が複数あるときは、基本の打ち方に近い方（rank が小さい方）だけ残す
    const next = new Map<string, ParseState>();
    for (const state of this.states) {
      for (const advanced of this.advance(state, lowered)) {
        const id = stateId(advanced);
        const existing = next.get(id);
        if (existing === undefined || compareRank(advanced.rank, existing.rank) < 0) {
          next.set(id, advanced);
        }
      }
    }

    if (next.size === 0) {
      return { isCorrect: false, isFinished: false };
    }

    const alive = [...next.values()];
    const done = alive.find((state) => state.unitIndex >= this.units.length);
    if (done !== undefined) {
      this.states = [done];
      this.finished = true;
    } else {
      this.states = alive;
    }
    return { isCorrect: true, isFinished: this.finished };
  }

  /**
   * 次に押すべきキー。解釈が複数あるときは、基本の打ち方に最も近い解釈のキー。
   * 例: 「かんこ」で n を打った直後は、k（n 1回で「ん」を打ち終えた解釈）を返す。
   */
  peekExpectedKey(): string | null {
    const primary = this.primaryState();
    return primary === undefined ? null : this.expectedKeyOf(primary);
  }

  /**
   * いまの状態から最後まで、基本の打ち方で打つときのキーの並び（画面にローマ字を出すため。状態は変えない）。
   * 先頭の1文字は peekExpectedKey と同じ。打った分に合わせて変わる（「し」を sh まで打てば、残りは i から）。
   * 表を別に持たず、判定と同じ advance と expectedKeyOf でたどるので、表示と判定がずれない（2026-11-29）
   */
  previewKeys(): string {
    if (!this.started || this.finished) {
      return "";
    }
    let state = this.primaryState();
    let keys = "";
    // 1かなは多くても4打。たどり方の間違いで止まらなくなるのを防ぐ上限
    const limit = this.units.reduce((sum, unit) => sum + unit.kanaLength, 0) * 4 + 4;
    while (state !== undefined && state.unitIndex < this.units.length && keys.length < limit) {
      const key = this.expectedKeyOf(state);
      if (key === null) {
        break;
      }
      keys += key;
      // handleKey と同じく、進めた解釈のうち基本の打ち方に最も近いものを選ぶ
      let best: ParseState | undefined;
      for (const advanced of this.advance(state, key)) {
        if (best === undefined || compareRank(this.effectiveRank(advanced), this.effectiveRank(best)) < 0) {
          best = advanced;
        }
      }
      state = best;
    }
    return keys;
  }

  /** お題を打ち切ったか */
  isFinished(): boolean {
    return this.finished;
  }

  /** 打ち具合（進捗バーなどの表示用） */
  getProgress(): JapaneseEngineProgress {
    const totalKana = this.units.reduce((sum, unit) => sum + unit.kanaLength, 0);
    if (this.finished) {
      return { completedKana: totalKana, totalKana, typedInCurrentKana: "" };
    }
    const primary = this.primaryState();
    if (primary === undefined) {
      return { completedKana: 0, totalKana, typedInCurrentKana: "" };
    }
    const completedKana = this.units
      .slice(0, primary.unitIndex)
      .reduce((sum, unit) => sum + unit.kanaLength, 0);
    return { completedKana, totalKana, typedInCurrentKana: primary.typed };
  }

  /** 1つの解釈を、1キーぶん進める。進められなければ空の配列を返す。 */
  private advance(state: ParseState, key: string): ParseState[] {
    const unit = this.units[state.unitIndex];
    if (unit === undefined) {
      return [];
    }
    const result: ParseState[] = [];

    // 「っ」を、次の子音を重ねて打つ（kka の最初の k）。重ねた文字が、次の単位の頭になる。
    if (unit.kind === "sokuon" && state.typed === "" && DOUBLING_KEY.test(key)) {
      const following = this.units[state.unitIndex + 1];
      if (
        following !== undefined &&
        following.kind === "normal" &&
        following.candidates.some((candidate) => isAllowedAfterDouble(candidate, key))
      ) {
        result.push({
          unitIndex: state.unitIndex + 1,
          typed: "",
          mustStart: key,
          rank: [...state.rank, DOUBLE_RANK],
        });
      }
    }

    // 普通の打ち方
    const target = state.typed + key;
    for (const [candidateIndex, candidate] of unit.candidates.entries()) {
      if (state.typed === "" && !isAllowedAfterDouble(candidate, state.mustStart)) {
        continue;
      }
      if (!candidate.startsWith(target)) {
        continue;
      }
      if (candidate === target) {
        // 候補と完全に一致した → この単位を打ち切って、次へ
        result.push({
          unitIndex: state.unitIndex + 1,
          typed: "",
          mustStart: null,
          rank: [...state.rank, candidateIndex],
        });
      } else {
        result.push({ unitIndex: state.unitIndex, typed: target, mustStart: null, rank: state.rank });
      }
    }
    return result;
  }

  /** 基本の打ち方に最も近い解釈を選ぶ */
  private primaryState(): ParseState | undefined {
    let best: ParseState | undefined;
    let bestRank: readonly number[] = [];
    for (const state of this.states) {
      const rank = this.effectiveRank(state);
      if (best === undefined || compareRank(rank, bestRank) < 0) {
        best = state;
        bestRank = rank;
      }
    }
    return best;
  }

  /**
   * 解釈を比べるための順位。打ちかけの単位があるときは、その単位で次に選ぶ候補の番号も足す。
   * 例: 「ん」を n まで打った解釈は、n で打ち終えたもの（番号 0）より、nn の途中（番号 1）の方が後ろになる。
   */
  private effectiveRank(state: ParseState): readonly number[] {
    if (state.typed === "") {
      return state.rank;
    }
    const unit = this.units[state.unitIndex];
    const index =
      unit === undefined
        ? 0
        : unit.candidates.findIndex(
            (candidate) => candidate.startsWith(state.typed) && candidate.length > state.typed.length,
          );
    return [...state.rank, Math.max(index, 0)];
  }

  private expectedKeyOf(state: ParseState): string | null {
    const unit = this.units[state.unitIndex];
    if (unit === undefined) {
      return null;
    }

    // 打ちかけがあるとき: 合っている候補のうち、先頭のものの続き
    if (state.typed !== "") {
      const candidate = this.pickShown(
        unit.candidates.filter((c) => c.startsWith(state.typed) && c.length > state.typed.length),
      );
      return candidate === undefined ? null : candidate.charAt(state.typed.length);
    }

    // 「っ」は、次の子音を重ねるのが基本の打ち方
    if (unit.kind === "sokuon") {
      const following = this.units[state.unitIndex + 1];
      const shownNext = following?.kind === "normal" ? this.pickShown(following.candidates) : undefined;
      // ヘボン式で見せるときは、「っち」「っちゃ」を cchi ではなく、よく見かける tchi・tcha にする（判定は両方通る）
      const head = this.preferHepburn && shownNext?.startsWith("ch") === true ? "t" : shownNext?.charAt(0);
      if (
        head !== undefined &&
        DOUBLING_KEY.test(head) &&
        following?.candidates.some((candidate) => isAllowedAfterDouble(candidate, head)) === true
      ) {
        return head;
      }
    }

    const candidate = this.pickShown(unit.candidates.filter((c) => isAllowedAfterDouble(c, state.mustStart)));
    return candidate === undefined ? null : candidate.charAt(0);
  }
}
