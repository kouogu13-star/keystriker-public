"use client";

// 盤面。お題を表示し、押されたキーをエンジンに渡して、結果を見せる。
// 判定はエンジン（src/engines/）の仕事。ここでは判定を書かない。
// 正誤は色だけに頼らず、下線（打てた）・枠（いま打つ）・✕印と点線（ミス）でも伝える。
// 盤面を作るたびに 3・2・1 のカウントダウンをして、0 から打てるようにする。流れの決まりは src/lib/raceFlow.ts。

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import {
  cpuFinishMs,
  cpuKanaAt,
  cpuNextChangeMs,
  isCpuRushingAt,
  isCpuStunnedAt,
  rushBoundaryInMs,
  stunEndsInMs,
  totalStunMs,
  type CpuPace,
  type RushInterval,
  type StunInterval,
} from "@/lib/cpuRival";
import {
  appliedWeakStunMs,
  appliedWeakStuns,
  attackResult,
  battleStep,
  battleTimeEffect,
  cpuRushFrom,
  effectScale,
  matchStuns,
  pickGuardWord,
  startBattle,
  summarizeBattle,
  weakPointsSpent,
  weakStunTotalMs,
  type AttackResult,
  type BattleState,
} from "@/lib/battleRace";
import { CALIBRATION_WORDS, calibratedPace, pausedMs } from "@/lib/calibration";
import { battleCalloutQueue, type BattleCalloutKind } from "@/lib/battleCallout";
import { raceResult, type RaceResult } from "@/lib/raceResult";
import { EmptyReadingError, UnsupportedCharacterError } from "@/engines/japanese/errors";
import {
  attributeMissesToNextCorrectKey,
  createKeystrokeLog,
  isImeKey,
  loggedExpectedKey,
  shouldJudgeKey,
} from "@/lib/keystrokeLog";
import type { GrowthChange, GrowthNews } from "@/lib/growingCpu";
import { categoryName, describeKey, getMessages, type Messages } from "@/lib/messages";
import { addMissedIndex, buildReadingCells, cpuMarker, type ReadingCell } from "@/lib/readingView";
import { countShiftMisses, topMissedKeys } from "@/lib/missKeys";
import { isCapsLockOn, isWarningStatus } from "@/lib/capsLock";
import { elapsedMsBetween, fromEventTime, perfNow, type PerfMs } from "@/lib/raceClock";
import {
  advanceRace,
  canType,
  countdownDisplay,
  finishRace,
  nextDisplayChangeMs,
  onPageHidden,
  onPageVisible,
  raceElapsedMs,
  raceStateAtKey,
  startCountdown,
  type CountdownDisplay,
  type RaceState,
} from "@/lib/raceFlow";
import type { FinishedPlay } from "@/lib/sessionRecord";
import { buildMatchCourse, locateKana, type MatchCourse } from "@/lib/match";
import { keyPitchRate, playSound, resultSoundOf, type SoundName } from "@/lib/sound";
import { weakHitsOnKey } from "@/lib/weakPoints";
import { weakKeysInMatch, type LanguageKit } from "@/lib/languageKit";
import { computeStats } from "@/lib/stats";
import type { Topic } from "@/lib/topics";
import type { BoardEngine, GameMode, KeystrokeLog } from "@/types/typing";
import { BattleBar, type AttackFlash } from "./BattleBar";
import { GameHeader } from "./GameHeader";
import { SoundToggle } from "./SoundToggle";
import { ResultPanel, type ResultData } from "./ResultPanel";
import buttonStyles from "./GameButton.module.css";
import styles from "./TypingBoard.module.css";

/** 打ち切ってから、結果の画面の「次の試合」ボタンにフォーカスを当てるまでのミリ秒（勢いの Enter を受け流すため） */
const RESULT_FOCUS_DELAY_MS = 700;

/** BATTLE RACE で、コンボ攻撃が出たことを知らせる文を出しておくミリ秒 */
const ATTACK_FLASH_MS = 1500;
/** お題の上に出す BATTLE RACE の知らせを、出しておく時間（battleCallout.ts） */
const CALLOUT_MS = 1400;
/** 2つ重なったときの1つ目を出しておく時間（2つ目のガードの知らせを、その語を打っている間に出すため短め） */
const CALLOUT_QUEUED_MS = 900;

interface LastKey {
  readonly key: string;
  readonly isCorrect: boolean;
}

/** 画面に見せる状態（エンジンの中身を、描画用に写し取ったもの） */
interface BoardView {
  readonly completedKana: number;
  readonly typedInCurrentKana: string;
  readonly nextKey: string | null;
  readonly finished: boolean;
  readonly lastKey: LastKey | null;
  /** ミスしたかなの位置。打ち終えた後も跡を残すために持っておく */
  readonly missedIndexes: ReadonlySet<number>;
  /** これまでのミスの回数。揺れのアニメーションを、連続ミスでも毎回やり直すために使う */
  readonly missCount: number;
  /** 打ち切ったときの結果。打っている間は null（表示は打ち切ったときだけ） */
  readonly result: ResultData | null;
  /**
   * 日本語のローマ字の行（2026-11-29）。この語で正しく打ったキーと、ここから先の打ち方（先頭が次に押すキー）。
   * 英語は打つ文字がそのまま見えているので、どちらも空
   */
  readonly romajiTyped: string;
  readonly romajiRest: string;
}

type Session =
  | {
      readonly ok: true;
      /** 試合の語ごとのエンジン（1語目から順に使う）。最初に全部作って、お題が使えるかを確かめておく */
      readonly engines: readonly BoardEngine[];
      readonly view: BoardView;
      /**
       * CPU が進む道筋。各語の基本の打ち方をつなげた、1キーごとの「試合の最初から数えて打ち切ったかなの数」
       * （match.ts の buildMatchCourse）。CPU は10語を止まらずに打つ
       */
      readonly course: MatchCourse;
    }
  | { readonly ok: false; readonly message: string };

/** ミスの記録（エンジンは持っていないので、画面側で積み上げる） */
interface MissRecord {
  readonly missedIndexes: ReadonlySet<number>;
  readonly missCount: number;
}

const NO_MISSES: MissRecord = { missedIndexes: new Set<number>(), missCount: 0 };

function snapshot(engine: BoardEngine, lastKey: LastKey | null, misses: MissRecord, romajiTyped = ""): BoardView {
  const progress = engine.getProgress();
  const romajiRest = engine.previewKeys?.() ?? "";
  return {
    romajiTyped,
    romajiRest,
    completedKana: progress.completedKana,
    typedInCurrentKana: progress.typedInCurrentKana,
    nextKey: engine.peekExpectedKey(),
    finished: engine.isFinished(),
    lastKey,
    missedIndexes: misses.missedIndexes,
    missCount: misses.missCount,
    result: null,
  };
}

/**
 * 試合の語ごとにエンジンを作ってお題をセットする。お題が悪いときは、型のあるエラーを画面用の文に直す。
 * 試合の途中で「この語は使えない」と止まらないよう、最初に全部の語を確かめる
 */
function createSession(topics: readonly Topic[], kit: LanguageKit, m: Messages): Session {
  const engines: BoardEngine[] = [];
  for (const topic of topics) {
    const engine = kit.createEngine();
    try {
      engine.start(topic.text, topic.reading);
    } catch (error: unknown) {
      if (error instanceof EmptyReadingError || error instanceof UnsupportedCharacterError) {
        return { ok: false, message: m.topicUnusable(error.message) };
      }
      // 想定外のエラーは握りつぶさず、そのまま投げる
      throw error;
    }
    engines.push(engine);
  }
  const first = engines[0];
  if (first === undefined) {
    return { ok: false, message: m.noTopics };
  }
  // エンジンがお題を受け付けた後なので、ここで読みのエラーは起きない。
  // 起きるのはエンジンの不具合（BasicStrokeError）だけなので、握りつぶさずにそのまま投げる
  const course = buildMatchCourse(topics.map((topic) => kit.strokeProgress(topic.reading)));
  return { ok: true, engines, view: snapshot(first, null, NO_MISSES), course };
}

/** かな1文字に付ける CSS クラスを決める。状態ごとに、色以外の目印（下線・枠・点線）も付く */
function cellClassName(cell: ReadingCell, shaking: boolean): string {
  // CSS Modules の型では、どのクラスも「無いかもしれない」（undefined）扱いになる。
  // 「まだ」のかなは目印が無いので、実際に CSS にクラスが無い。最後に undefined を取り除く
  const names: (string | undefined)[] = [
    styles.cell,
    styles[cell.state],
    cell.missed ? styles.missed : undefined,
    shaking ? styles.shake : undefined,
  ];
  return names.filter((name): name is string => name !== undefined).join(" ");
}

/** お題の上に出す知らせの文。switch で全部書くので、種類を足して書き忘れると型エラーになる */
function calloutText(kind: BattleCalloutKind, m: Messages): string {
  switch (kind) {
    case "attackHit":
      return m.calloutAttackHit;
    case "attackNoEffect":
      return m.calloutAttackNoEffect;
    case "guardWarning":
      return m.calloutGuardWarning;
    case "guardStart":
      return m.calloutGuardStart;
    case "guardBlocked":
      return m.calloutGuardBlocked;
    case "rush":
      return m.calloutRush;
  }
}

function statusMessage(view: BoardView, race: RaceState, imeOn: boolean, capsLockOn: boolean, m: Messages): string {
  if (view.finished) {
    return m.done;
  }
  // IME がオンのまま打っているあいだは、ほかの文より先にそれを伝える（これを直さないと1文字も打てないため）
  if (imeOn) {
    return m.imeOnWarning;
  }
  // 英語で CapsLock がオンだと、打った文字が全部大文字になって全部ミスになるので、その理由を伝える
  if (capsLockOn) {
    return m.capsLockWarning;
  }
  // カウントダウン中（タブが裏に回って止めているときも）は、まだ打てないことを伝える
  if (!canType(race)) {
    return m.countdownWait;
  }
  if (view.lastKey === null) {
    return m.countdownGo;
  }
  const shown = describeKey(view.lastKey.key, m);
  // ミスの文には ✕ が付く（色が見えなくてもミスだとわかるように。文言は messages.ts）
  if (view.lastKey.isCorrect) {
    return m.keyCorrect(shown);
  }
  // ミスしても状態は進まないので、いま次に押すキーが、そのまま正しいキー。押したキーと並べて伝える（2026-11-29）
  const expected = view.nextKey === null ? "" : m.keyMissExpected(describeKey(view.nextKey, m));
  return `${m.keyMiss(shown)}${expected}`;
}

interface TypingBoardProps {
  /** 1試合で打つ語（match.ts の pickMatchItems で選んだ10語）。この順に打つ */
  readonly topics: readonly Topic[];
  /** 相手の CPU の名前（「ふつう」「成長する CPU」など。ヘッダーの「VS …」に出す） */
  readonly rivalName: string;
  /** 「もう一度（同じお題）」ボタンが押されたときに呼ぶ */
  readonly onRetry: () => void;
  /** 「次のお題」ボタンが押されたときに呼ぶ */
  readonly onNext: () => void;
  /** 成長する CPU を選んで次の試合に進む。もう選んでいるときは null */
  readonly onChallengeGrowing: (() => void) | null;
  /** 「設定に戻る」ボタンが押されたときに呼ぶ（スタート画面に戻る） */
  readonly onChangeSpeed: () => void;
  /**
   * CPU ライバルの動き方（速さと、1キー目を押すまでの時間）。盤面は、作ったときの値だけを使う
   * （後から値が変わっても、この盤面の競走と表示は変えない）
   */
  readonly cpuPace: CpuPace;
  /** 試合の最初の3語で CPU の速さを決めるか（calibration.ts）。決まるまで cpuPace は使わない */
  readonly calibrate: boolean;
  /** 打ち切ったときに呼ぶ（記録の保存に使う）。キーを処理している最中に1回だけ呼ぶ */
  readonly onFinished: (play: FinishedPlay) => void;
  /** この回で成長する CPU がどう変わったか（親が記録を保存した後に渡す）。それまでは null */
  readonly growth: GrowthChange | null;
  /** 前の試合で CPU が育ったことの知らせ。カウントダウンの間だけ出す */
  readonly growthNews: GrowthNews | null;
  /** ブラウザ内に記録を保存できなかったか */
  readonly storageFailed: boolean;
  /** 苦手キー（多くて3つ。weakKeys.ts）。空なら弱点の印を出さない */
  readonly weakKeys: readonly string[];
  /** 打つ言語の部品（エンジン・CPU の進み方・弱点の印。languageKit.ts）。盤面は、作ったときの値だけを使う */
  readonly kit: LanguageKit;
  /** 試合の種類。"battle" なら BATTLE RACE（コンボ攻撃とガードがある。src/lib/battleRace.ts） */
  readonly mode: GameMode;
}

export function TypingBoard({ topics, rivalName, onRetry, onNext, onChallengeGrowing, onChangeSpeed, cpuPace: initialCpuPace, calibrate, onFinished, growth, growthNews, storageFailed, weakKeys, kit, mode }: TypingBoardProps) {
  // 文言は辞書から引く（直書きしない）。言語の切り替えを作るまでは日本語
  const m = getMessages();
  // この盤面で競走する CPU の動き方。盤面を作ったときの値のまま、最後まで使う。
  // 成長する CPU は、打ち切って記録を保存すると強さが変わり、親から渡る値も変わる。それをそのまま使うと、
  // 結果の画面のヘッダーが「いま競走した速さ」ではなく「次の速さ」に変わってしまった
  // （191 WPM と競走したのに、打ち切った後のヘッダーが 190 WPM。2026-11-11 に画面で見つけた）。
  // 新しい速さは、次に作る盤面（もう一度・次の試合）から使う
  // ただし、最初の3語で速さを決める試合だけは、決まったときに1回置き換える（calibration.ts）。
  // 測っている間（calibrating）は、CPU の位置も速さも画面に出さない。キーの処理の中では ref の方を読む
  const [cpuPace, setCpuPace] = useState<CpuPace>(initialCpuPace);
  const cpuPaceRef = useRef<CpuPace>(initialCpuPace);
  const [calibrating, setCalibrating] = useState(calibrate);
  const calibratingRef = useRef(calibrate);
  // 最初の1回だけ作る。再描画のたびに作り直さない
  const [session] = useState<Session>(() => createSession(topics, kit, m));
  const [view, setView] = useState<BoardView | null>(session.ok ? session.view : null);
  // いま何語目を打っているか（0 始まり）。画面には state を、キーの処理の中では ref を使う
  const [wordIndex, setWordIndex] = useState(0);
  const wordIndexRef = useRef(0);
  // 語ごとの弱点のかなの位置。盤面を作ったときに1回だけ決める（打っている途中や、保存の後に印が変わらないように）
  const [weakByWord] = useState<readonly ReadonlySet<number>[]>(() =>
    topics.map((topic) => (session.ok ? kit.weakIndexes(topic.reading, weakKeys) : new Set<number>())),
  );
  const weakIndexes = weakByWord[wordIndex] ?? new Set<number>();
  // この試合に弱点の印が1つでも出るか（結果に弱点ヒットを出すかどうか）
  const hasWeakPoints = weakByWord.some((indexes) => indexes.size > 0);
  // 盤面の説明に出す苦手キー。この試合で印が1つも付かないキー（日本語の試合の空白など）は出さない
  const [shownWeakKeys] = useState<readonly string[]>(() =>
    weakKeysInMatch(
      kit,
      topics.map((topic) => topic.reading),
      weakKeys,
    ),
  );
  // 打鍵ログ。1打ごとに描き直す必要はないので、state ではなく ref（描き直しのきっかけにならない入れ物）に溜める
  const logsRef = useRef<KeystrokeLog[]>([]);
  // 最初に判定に回したキーを押した時刻（反応時間を測る）。ミスのキーでも、ここに入れる
  const firstKeyAtRef = useRef<PerfMs | null>(null);
  // 日本語入力（IME）がオンのままキーを押しているか（状態の文で知らせる。半角のキーが届いたら消す）
  const [imeOn, setImeOn] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  // 打ち切ったときにフォーカスを当てる「次のお題」ボタン
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const finished = view?.finished ?? false;
  // 結果の見出し（WIN! と勝ち負けの文）の id。結果の画面は盤面と入れ替わって出るだけなので、
  // 読み上げソフトは勝ち負けを自分からは読まない。フォーカスを移す「次のお題」の説明として結び付け、
  // ボタンに移ったときに「次のお題、ボタン、WIN! …」と続けて読まれるようにする
  const resultHeadlineId = useId();

  // 競走の流れ（カウントダウン → 競走中 → 打ち切り）。盤面を作った瞬間にカウントダウンを始める。
  // 画面の表示には state を、キーの処理などの中では ref（いつも最新の値を読める入れ物）を使う。
  // キーの処理は最初に1回だけ登録するので、state を直接読むと、登録したときの古い値のままになるため
  // タブが裏のまま盤面が作られたとき（スタートの直後にタブを切り替えた、など）は、visibilitychange が来ないので、
  // 作る時点で確かめて待つ。表に戻ったら、下の visibilitychange の処理で 3 から始まる（2026-12-11 Claude Code のレビュー）
  const [race, setRace] = useState<RaceState>(() =>
    document.hidden ? onPageHidden(startCountdown(perfNow())) : startCountdown(perfNow()),
  );
  const raceRef = useRef<RaceState>(race);
  const updateRace = useCallback((next: RaceState): void => {
    raceRef.current = next;
    setRace(next);
  }, []);
  // 盤面を作った直後は、カウントダウンの「3」
  const [countdown, setCountdown] = useState<CountdownDisplay>(3);
  // 「スタート！」の音を鳴らしたか（タイマーが何回呼ばれても、1回だけ鳴らす）
  const goSoundPlayedRef = useRef(false);

  // カウントダウンの表示を進める。表示が次に変わる時刻（nextDisplayChangeMs）まで待って更新する。
  // 画面の描き直しの合図（requestAnimationFrame）に任せると、ブラウザが間引いたときに
  // 「スタート！」の長さがぶれたため、タイマーで変わる時刻ちょうどに起こす形にした。
  // 時計の起点（カウントダウンを始めた時刻、または 0 の時刻）が変わったら、数え直す。
  // 打ち切っても起点は変わらないので、「スタート！」の間に打ち切っても、同じ長さで消える
  const clockOrigin =
    race.phase === "countdown" ? race.startedAt : race.phase === "waiting" ? null : race.zeroAt;
  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | undefined;
    const tick = (): void => {
      const now = perfNow();
      const current = raceRef.current;
      const next = advanceRace(current, now);
      if (next !== current) {
        updateRace(next);
      }
      // 値が変わらないときの setCountdown は、React が描き直しを省く
      const display = countdownDisplay(next, now);
      setCountdown(display);
      // 0 になった瞬間に、1回だけ「スタート！」の音を鳴らす
      if (display === "go" && !goSoundPlayedRef.current) {
        goSoundPlayedRef.current = true;
        playSound("go");
      }
      const wait = nextDisplayChangeMs(next, now);
      if (wait !== null) {
        timerId = setTimeout(tick, wait);
      }
    };
    // 最初の1回も、タイマーから呼ぶ（effect の中で直接 state を変えないため）
    timerId = setTimeout(tick, 0);
    return () => {
      clearTimeout(timerId);
    };
  }, [clockOrigin, updateRace]);

  // CPU が打ち切ったかなの数。カウントダウン中は 0（最初のかなにいる）
  const [cpuKana, setCpuKana] = useState(0);
  const cpuStrokes = session.ok ? session.course.strokes : null;
  // C2: CPU が止まっている区間（弱点をミスなしで打つたびに増える）。キーの処理の中では ref の方を読む
  const [stuns, setStuns] = useState<readonly StunInterval[]>([]);
  // ◆ だけで止まった時間の合計（◆ の上限をかけた後。通常レース 1.0秒、BATTLE RACE 0.5秒）。◆ を ◇ に変えるかの判定に使う（キーの処理の中で計算して入れる）
  const [weakStunMs, setWeakStunMs] = useState(0);
  // ひるみの合計が上限に届いたか。届いたら弱点を打っても CPU は止まらないので、◆ を ◇ に変えて伝える
  // （効かない ◆ が残っていると、遊ぶ人には何が起きたか分からないため。おぐこう確定 2026-11-07）。
  // BATTLE RACE では、◆ だけの上限（0.5秒）か、◆ とコンボ攻撃を合わせた上限（1.5秒）に届いたら ◇ にする（battleRace.ts）
  const weakSpent = weakPointsSpent(mode, weakStunMs, stuns, effectScale(cpuPace.wpm));
  const stunsRef = useRef<readonly StunInterval[]>([]);
  // 弱点を打った時刻（0 からのミリ秒）。ここから matchStuns で区間を作り直す
  const stunStartsRef = useRef<number[]>([]);
  // BATTLE RACE: コンボ攻撃が出た時刻（0 からのミリ秒）。◆ の時刻と合わせて matchStuns で区間を作り直す
  const attackStartsRef = useRef<number[]>([]);
  // ガードに成功して、実際に加速を防いだか（CPU がゴールした後の成功では false。結果の説明に使う）
  const rushPreventedRef = useRef(false);
  // BATTLE RACE: CPU が加速している区間（ガードに失敗したときに1つだけ入る）。キーの処理の中では ref の方を読む
  const [rushes, setRushes] = useState<readonly RushInterval[]>([]);
  const rushesRef = useRef<readonly RushInterval[]>([]);
  // BATTLE RACE: コンボとガードの状態。ガードする語は、盤面を作ったときに1回だけ決める（通常レースでは使わない）
  const [battle, setBattle] = useState<BattleState>(() =>
    startBattle(mode === "battle" ? pickGuardWord(topics.length, Math.random) : null),
  );
  const battleRef = useRef<BattleState>(battle);
  // BATTLE RACE: コンボ攻撃が出た直後の表示（しばらくしたら消す）
  const [attackFlash, setAttackFlash] = useState<AttackFlash | null>(null);
  // お題の上に一瞬だけ大きく出す知らせ。id は、同じ種類が続いても動きをやり直すための番号
  // next は、同じキーで重なった2つ目（攻撃の後のガードの知らせ）。1つ目を少し短く出してから続けて出す
  const [callout, setCallout] = useState<{
    readonly id: number;
    readonly kind: BattleCalloutKind;
    readonly next: BattleCalloutKind | null;
  } | null>(null);
  const calloutIdRef = useRef(0);
  // いま CPU が加速しているか（「加速！」を出す）
  const [cpuRushing, setCpuRushing] = useState(false);
  // 弱点をミスなしで打ち終えた回数（結果の「弱点ヒット」）。CPU がもうゴールしていた後の分も数える
  const weakHitCountRef = useRef(0);
  // 弱点ヒットの数を、打っている間も画面（WEAK HIT）に出すための写し。数えるのは上の ref
  const [weakHits, setWeakHits] = useState(0);
  // ミスしたかなの位置（キーの処理の中で「ミスなしで打ち終えたか」を見るため。表示用の view とは別に持つ）
  const missedKanaRef = useRef<Set<number>>(new Set<number>());
  // この語で正しく打ったキー（日本語のローマ字の行の、打てた分。語が変わったら空にする）
  const romajiTypedRef = useRef("");
  // ミスなしで続けて打った数。打鍵音の高さに使う（語をまたいで数え、ミスで 0 に戻す）
  const cleanStreakRef = useRef(0);
  // いま CPU が止まっているか（「ひるみ！」を出す）
  const [cpuStunned, setCpuStunned] = useState(false);
  // 競走中だけ CPU を動かす。0 の時刻からの経過時間で位置を計算し、次に動く時刻まで待つ（cpuNextChangeMs）。
  // タブを裏に回してタイマーが遅れても、戻ったときの計算で正しい位置に飛ぶ。
  // 自分が打ち切ったら止める。CPU のカーソルは、自分がゴールした瞬間の位置のまま残る
  const racingZeroAt = race.phase === "racing" ? race.zeroAt : null;
  useEffect(() => {
    if (racingZeroAt === null || cpuStrokes === null || calibrating) {
      return;
    }
    let timerId: ReturnType<typeof setTimeout> | undefined;
    const tick = (): void => {
      const elapsedMs = elapsedMsBetween(racingZeroAt, perfNow());
      setCpuKana(cpuKanaAt(elapsedMs, cpuPace, cpuStrokes, stuns, rushes));
      setCpuStunned(isCpuStunnedAt(elapsedMs, stuns));
      setCpuRushing(isCpuRushingAt(elapsedMs, rushes, stuns));
      // 次にかなが進む時刻と、止まり終わる時刻（「ひるみ！」を消す）と、加速が終わる時刻（「加速！」を消す）の、早い方まで待つ
      const waits = [
        cpuNextChangeMs(elapsedMs, cpuPace, cpuStrokes, stuns, rushes),
        stunEndsInMs(elapsedMs, stuns),
        rushBoundaryInMs(elapsedMs, rushes),
      ].filter((wait): wait is number => wait !== null);
      if (waits.length > 0) {
        timerId = setTimeout(tick, Math.min(...waits));
      }
    };
    // 弱点を打って止まる区間が増えたとき（加速の区間が入ったときも）、ここからやり直して、すぐに反映する
    timerId = setTimeout(tick, 0);
    return () => {
      clearTimeout(timerId);
    };
  }, [racingZeroAt, cpuStrokes, cpuPace, stuns, rushes, calibrating]);

  // コンボ攻撃の知らせは、しばらくしたら消す（次の攻撃が出たら、その時点から数え直す）
  useEffect(() => {
    if (attackFlash === null) {
      return;
    }
    const timerId = setTimeout(() => setAttackFlash(null), ATTACK_FLASH_MS);
    return () => {
      clearTimeout(timerId);
    };
  }, [attackFlash]);

  // お題の上の知らせも、しばらくしたら消す（次の知らせが出たら、その時点から数え直す）
  useEffect(() => {
    if (callout === null) {
      return;
    }
    const { id, next } = callout;
    const timerId =
      next === null
        ? setTimeout(() => setCallout(null), CALLOUT_MS)
        : setTimeout(() => setCallout({ id: id + 0.5, kind: next, next: null }), CALLOUT_QUEUED_MS);
    return () => {
      clearTimeout(timerId);
    };
  }, [callout]);

  // タブを裏に回したとき。カウントダウン中なら止めて、表に戻ったら 3 からやり直す（競走中は止めない）
  useEffect(() => {
    const onVisibilityChange = (): void => {
      updateRace(
        document.hidden ? onPageHidden(raceRef.current) : onPageVisible(raceRef.current, perfNow()),
      );
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [updateRace]);

  // 打ち切ったら「次のお題」ボタンにフォーカスを当てる。
  // こうすると、Enter でも Space でもボタンが押せる（ブラウザ標準の動き）。自前で Enter を見る必要がない。
  // ただし、少し待ってから当てる（RESULT_FOCUS_DELAY_MS）。すぐに当てると、最後のキーを打った勢いで押した
  // Enter や Space で、結果を見る前に次の試合が始まってしまった（2026-11-11 の記録「直していないこと」3）。
  // 待っている間はどのボタンにもフォーカスが無いので、キーを押しても何も起きない。マウスではすぐ押せる
  useEffect(() => {
    if (!finished) {
      return;
    }
    const timerId = setTimeout(() => nextButtonRef.current?.focus(), RESULT_FOCUS_DELAY_MS);
    return () => {
      clearTimeout(timerId);
    };
  }, [finished]);

  useEffect(() => {
    if (!session.ok) {
      return;
    }
    const { engines, course } = session;
    const lastWord = engines.length - 1;
    const onKeyDown = (event: KeyboardEvent): void => {
      // ショートカット（Ctrl+C など）は邪魔しない
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      // いま打っている語のエンジン。語を打ち切ったら、待たずに次の語のエンジンに切り替える
      const currentWord = wordIndexRef.current;
      const engine = engines[currentWord];
      if (engine === undefined) {
        return;
      }
      // 打ち切った後のキーは、ミスにも記録にも数えない（エンジンの注意点）。
      // ここで何もせずに返すので、Enter や Space はフォーカスのあるボタンにそのまま届く
      if (engine.isFinished()) {
        return;
      }
      // 先に、キーを押した時刻で競走の状態を進める。表示のタイマーが遅れていても、
      // 0 を過ぎて押したキーを取りこぼさないため（raceFlow.ts の raceStateAtKey）
      const atKey = raceStateAtKey(raceRef.current, fromEventTime(event.timeStamp));
      if (atKey !== raceRef.current) {
        updateRace(atKey);
      }
      // 日本語入力（IME）がオンのまま押したキー。判定にもミスにも数えず、「IME がオン」と画面に出す。
      // 黙って捨てると、打っても何も起きず、理由が分からないため（下の説明の文は、試合中は目に入りにくい）。
      // カウントダウン中でも出して、スタートの前に気づけるようにする。半角のキーが届いたら消す
      if (isImeKey(event)) {
        setImeOn(true);
        return;
      }
      if (shouldJudgeKey(event)) {
        setImeOn(false);
        // 英語のときだけ。日本語はローマ字を大文字でも受け付けるので、案内は要らない
        setCapsLockOn(kit.language === "en" && isCapsLockOn(event));
      }
      // カウントダウン中のキーは、判定にもミスにも記録にも数えない（おぐこう確定 2026-10-17）
      if (!canType(atKey)) {
        return;
      }
      // 名前付きのキー（Shift など）、押しっぱなし、IME の入力中は、判定にも記録にも数えない。
      // 何を外すかの決まりは、テストできるよう shouldJudgeKey（src/lib/keystrokeLog.ts）にまとめてある
      if (!shouldJudgeKey(event)) {
        return;
      }
      // スペースでページが下に動くのを防ぐ
      event.preventDefault();
      // 反応時間は、カウントダウンの 0 から最初に押したキーまで。打鍵ログの Date.now ではなく、event.timeStamp で測る
      if (firstKeyAtRef.current === null) {
        firstKeyAtRef.current = fromEventTime(event.timeStamp);
      }

      // ミスは「いま打っているかな」のもの。キーを渡す前の位置を控えておく
      const indexBeforeKey = engine.getProgress().completedKana;
      // 押すべきだったキーは、押す「前」に聞いておく（押した後では次のキーに変わってしまう）
      const expectedKey = engine.peekExpectedKey();
      const result = engine.handleKey(event.key);

      // 打鍵ログを1件足す。打ち切る前なら押すべきキーは必ずあるので、null は来ない想定。
      // 万一 null なら、正しくないログを混ぜないよう記録しない
      if (expectedKey !== null) {
        const logs = logsRef.current;
        logs.push(
          createKeystrokeLog(
            {
              // 正しく押したときは、実際に押したキーを「押すべきだったキー」として残す（shi などの別の打ち方の人のため）
              expectedKey: loggedExpectedKey(expectedKey, event.key, result.isCorrect),
              pressedKey: event.key,
              isCorrect: result.isCorrect,
              timestamp: Date.now(),
            },
            logs[logs.length - 1] ?? null,
          ),
        );
      }

      // ローマ字の行の「打てた分」。正しく押したキーを、その人の打ち方のまま足していく
      if (result.isCorrect) {
        romajiTypedRef.current += event.key.toLowerCase();
      }
      cleanStreakRef.current = result.isCorrect ? cleanStreakRef.current + 1 : 0;

      // 3語打ち終えたら、ここまでの打ち方で CPU の速さを決める。下の弱点や攻撃の処理より先に決める
      if (calibratingRef.current && result.isFinished && currentWord + 1 >= CALIBRATION_WORDS && atKey.phase === "racing") {
        const logs = logsRef.current;
        const measured = calibratedPace({
          elapsedMs: elapsedMsBetween(atKey.zeroAt, fromEventTime(event.timeStamp)),
          reactionMs: elapsedMsBetween(atKey.zeroAt, firstKeyAtRef.current),
          correctKeys: logs.filter((log) => log.isCorrect).length,
          firstKeyCorrect: logs[0]?.isCorrect ?? false,
          pausedMs: pausedMs(logs.map((log) => log.intervalMs).filter((ms): ms is number => ms !== null)),
        });
        if (measured !== null) {
          cpuPaceRef.current = measured;
          setCpuPace(measured);
        }
        calibratingRef.current = false;
        setCalibrating(false);
        // 測っている間に打った弱点のひるみも、決まった速さに合わせた長さで数え直す
        const scale = effectScale(cpuPaceRef.current.wpm);
        const rescaled = matchStuns(mode, stunStartsRef.current, attackStartsRef.current, scale);
        stunsRef.current = rescaled;
        setStuns(rescaled);
        setWeakStunMs(weakStunTotalMs(mode, stunStartsRef.current, scale));
      }
      const pace = cpuPaceRef.current;
      // ひるみと加速の長さを、CPU の速さに合わせる倍率（battleRace.ts）
      const scale = effectScale(pace.wpm);
      // CPU がまだゴールしていないか。測っている間は必ず走っている（自分と同じ速さと出遅れで走らせるので、3語のうちにゴールしない）
      const isCpuRunningAt = (ms: number): boolean =>
        calibratingRef.current ||
        cpuKanaAt(ms, pace, course.strokes, stunsRef.current, rushesRef.current) < course.totalKana;

      // C2: 弱点のかなをミスなしで打ち終えたら、CPU を止める（おぐこう確定 2026-10-26）
      if (!result.isCorrect) {
        missedKanaRef.current.add(indexBeforeKey);
      }
      const hits = weakHitsOnKey(
        indexBeforeKey,
        engine.getProgress().completedKana,
        weakByWord[currentWord] ?? new Set<number>(),
        missedKanaRef.current,
      );
      let stunned = false;
      if (hits.length > 0 && atKey.phase === "racing") {
        weakHitCountRef.current += hits.length;
        setWeakHits(weakHitCountRef.current);
        // 止まり始める時刻も、キーを押した時刻（event.timeStamp）で決める。勝ち負けと同じ時計
        const hitAtMs = elapsedMsBetween(atKey.zeroAt, fromEventTime(event.timeStamp));
        // CPU がもう試合を打ち切っていたら、止めない（タイムも変わらない）
        if (isCpuRunningAt(hitAtMs)) {
          stunStartsRef.current.push(hitAtMs);
          const nextStuns = matchStuns(mode, stunStartsRef.current, attackStartsRef.current, scale);
          // 上限に届いていたら合計は増えない。そのときはひるみの音を鳴らさない（止まっていないのに鳴ると嘘になる）
          stunned = totalStunMs(nextStuns) > totalStunMs(stunsRef.current);
          stunsRef.current = nextStuns;
          setStuns(nextStuns);
          setWeakStunMs(weakStunTotalMs(mode, stunStartsRef.current, scale));
        }
      }

      // BATTLE RACE: コンボ攻撃とガード（src/lib/battleRace.ts）。自分のキー入力や判定は止めず、CPU の進み方だけを変える
      let battleSound: SoundName | null = null;
      if (mode === "battle" && atKey.phase === "racing") {
        const step = battleStep(battleRef.current, {
          wordIndex: currentWord,
          isCorrect: result.isCorrect,
          wordFinished: result.isFinished,
        });
        battleRef.current = step.state;
        setBattle(step.state);
        // 起きた時刻も、キーを押した時刻（event.timeStamp）で決める。勝ち負けと同じ時計
        const atMs = elapsedMsBetween(atKey.zeroAt, fromEventTime(event.timeStamp));
        // CPU がもう試合を打ち切っていたら、止めも加速もしない（タイムも変わらない）
        const cpuRunning = isCpuRunningAt(atMs);
        if (step.guardBlocked && cpuRunning) {
          rushPreventedRef.current = true;
        }
        let attackForCallout: AttackResult | null = null;
        if (step.attack) {
          const stunBeforeMs = totalStunMs(stunsRef.current);
          if (cpuRunning) {
            attackStartsRef.current.push(atMs);
            const nextStuns = matchStuns(mode, stunStartsRef.current, attackStartsRef.current, scale);
            stunsRef.current = nextStuns;
            setStuns(nextStuns);
          }
          // 効いたかと、効かなかった理由（ひるみの上限か、CPU がもうゴールしていたか）。決まりは battleRace.ts の attackResult
          const attack = attackResult(cpuRunning, stunBeforeMs, totalStunMs(stunsRef.current));
          setAttackFlash({ id: step.state.attacks, result: attack });
          attackForCallout = attack;
          battleSound = attack === "hit" ? "attack" : step.guardBlocked ? "guard" : null;
        } else if (step.guardBlocked) {
          battleSound = "guard";
        }
        // CPU がもうゴールしていたら加速しないので、加速の音も鳴らさない（鳴ると嘘になる。ミスの音のままにする）
        const rushApplied = step.guardFailed && cpuRunning;
        if (rushApplied) {
          const nextRushes = [cpuRushFrom(atMs, scale)];
          rushesRef.current = nextRushes;
          setRushes(nextRushes);
          battleSound = "rush";
        }
        // お題のすぐ上の行に大きく出す知らせ（どれを出すかの決まりは battleCallout.ts）。
        // CPU がもうゴールしていたら加速攻撃は来ないので、ガードの知らせは出さない（「加速を防いだ」が事実と合わなくなるため。12/19 のレビュー）
        const [calloutKind, calloutNext] = battleCalloutQueue({
          attack: attackForCallout,
          guardBlocked: step.guardBlocked && cpuRunning,
          rushApplied,
          nextWord: result.isFinished && currentWord < lastWord ? currentWord + 1 : null,
          guardWord: step.state.guardWord,
          guardPending: step.state.guard === "pending" && cpuRunning,
        });
        if (calloutKind !== undefined) {
          calloutIdRef.current += 1;
          setCallout({ id: calloutIdRef.current, kind: calloutKind, next: calloutNext ?? null });
        }
      }

      // 語を打ち切ったが、まだ次の語がある。待たずに次の語へ進む（カウントダウンは試合の最初の1回だけ）
      if (result.isFinished && currentWord < lastWord) {
        const nextWord = currentWord + 1;
        const nextEngine = engines[nextWord];
        if (nextEngine !== undefined) {
          wordIndexRef.current = nextWord;
          setWordIndex(nextWord);
          // ミスの跡は語ごと。次の語は、まっさらな状態から
          missedKanaRef.current = new Set<number>();
          romajiTypedRef.current = "";
          playSound(battleSound ?? (stunned ? "stun" : "word"));
          // ミスの跡（どのかなでミスしたか）は語ごとに消すが、ミスの回数（MISS）は試合を通して数える
          const nextView = snapshot(nextEngine, { key: event.key, isCorrect: result.isCorrect }, NO_MISSES);
          setView((prev) => ({ ...nextView, missCount: prev?.missCount ?? 0 }));
          return;
        }
      }
      if (!result.isFinished) {
        const sound = battleSound ?? (stunned ? "stun" : result.isCorrect ? "key" : "miss");
        // 打鍵音だけ、ミスなしが続くほど高くする（sound.ts の keyPitchRate）
        playSound(sound, sound === "key" ? keyPitchRate(cleanStreakRef.current) : 1);
      }

      // 打ち切ったら、タイムを決める。打ち切ったキーを押した時刻は event.timeStamp（performance.now と同じ時計）。
      // 打鍵ログの時刻（Date.now）は使わない。時計を混ぜないため（raceClock.ts の PerfMs 型で守る）
      let elapsedMs = 0;
      let reactionMs = 0;
      let race: RaceResult | null = null;
      if (result.isFinished) {
        const finishedRace = finishRace(raceRef.current, fromEventTime(event.timeStamp));
        updateRace(finishedRace);
        elapsedMs = raceElapsedMs(finishedRace) ?? 0;
        // CPU のカーソルを、自分がゴールした瞬間の位置にそろえる（タイマーが少し遅れていても、ずれを残さない）
        setCpuKana(cpuKanaAt(elapsedMs, pace, course.strokes, stunsRef.current, rushesRef.current));
        setCpuStunned(false);
        setCpuRushing(false);
        // 勝ち負けも、同じ時計（0 の時刻と event.timeStamp）から決める。
        // 打てるのは競走中だけなので、ここでは必ず finished になっている
        if (finishedRace.phase === "finished") {
          race = raceResult(
            finishedRace.zeroAt,
            finishedRace.finishAt,
            // CPU のタイムには、ゴール前に実際に止まっていた時間を足す（重なりは二重に数えない）。
            // BATTLE RACE で加速していた分は、タイムが縮む
            cpuFinishMs(pace, course.strokes.length, stunsRef.current, rushesRef.current),
          );
          playSound(resultSoundOf(race.outcome));
          // 記録の保存は親に任せる。最初のキーの時刻は、打ち切ったキーより前に必ず入っている
          const firstKeyAt = firstKeyAtRef.current ?? finishedRace.finishAt;
          reactionMs = elapsedMsBetween(finishedRace.zeroAt, firstKeyAt);
          onFinished({
            durationMs: elapsedMs,
            reactionMs,
            // ミスの押すべきキーを、その人の打ち方（そのあと正しく押したキー）に直してから記録する
            logs: attributeMissesToNextCorrectKey(logsRef.current),
            // 負けは差の大きさで2つに分かれているが、記録には1つにまとめ、差を別に残す
            result: {
              outcome: race.outcome === "win" || race.outcome === "draw" ? race.outcome : "lose",
              gapTenths: race.gapTenths,
            },
            cpuPace: pace,
          });
        }
      }

      const lastKey: LastKey = { key: event.key, isCorrect: result.isCorrect };
      // エンジンの読み取りと成績の計算は、ここ（キーを処理した直後）で済ませる。
      // 下の更新関数の中で読むと、React が後で呼んだときに状態がずれるおそれがあるため
      const base: BoardView = {
        ...snapshot(engine, lastKey, NO_MISSES, romajiTypedRef.current),
        // 結果は、打ち切ったときに一度だけ計算する
        result:
          race !== null
            ? {
                stats: computeStats(logsRef.current, elapsedMs, reactionMs),
                // 結果の「間違えやすいキー」も、記録と同じく、その人の打ち方のキーで数える
                topMissKeys: topMissedKeys(attributeMissesToNextCorrectKey(logsRef.current)),
                shiftMisses: countShiftMisses(attributeMissesToNextCorrectKey(logsRef.current)),
                race,
                // ◆ で実際に止まった時間。BATTLE RACE ではコンボ攻撃の分を除く（その分は battle の欄に出す）
                weak: weakByWord.some((indexes) => indexes.size > 0)
                  ? {
                      hits: weakHitCountRef.current,
                      stunMs: appliedWeakStunMs(mode, stunStartsRef.current, stunsRef.current, scale),
                      keys: shownWeakKeys,
                    }
                  : null,
                // 攻撃で稼いだ時間と加速で取られた時間は、CPU のタイムを「あり」と「なし」で計算し直した差（battleRace.ts の battleTimeEffect）
                battle:
                  mode === "battle"
                    ? summarizeBattle(
                        battleRef.current,
                        battleTimeEffect(
                          (stuns, rushes) => cpuFinishMs(pace, course.strokes.length, stuns, rushes),
                          stunsRef.current,
                          appliedWeakStuns(mode, stunStartsRef.current, stunsRef.current, scale),
                          rushesRef.current,
                        ),
                        rushesRef.current.length > 0,
                        rushPreventedRef.current,
                      )
                    : null,
              }
            : null,
      };
      setView((prev) => {
        const misses: MissRecord = prev ?? NO_MISSES;
        if (result.isCorrect) {
          return { ...base, missedIndexes: misses.missedIndexes, missCount: misses.missCount };
        }
        return {
          ...base,
          missedIndexes: addMissedIndex(misses.missedIndexes, indexBeforeKey),
          missCount: misses.missCount + 1,
        };
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [session, updateRace, onFinished, weakByWord, shownWeakKeys, mode, kit.language]);

  if (!session.ok || view === null) {
    return (
      <section className={styles.board}>
        <p role="alert">{session.ok ? m.setupFailed : session.message}</p>
      </section>
    );
  }

  // いま打っている語。createSession が全部の語を確かめているので、ふつうは必ずある
  const topic = topics[wordIndex] ?? topics[0];
  if (topic === undefined) {
    return (
      <section className={styles.board}>
        <p role="alert">{m.noTopics}</p>
      </section>
    );
  }
  const cells = buildReadingCells(topic.reading, view.completedKana, view.missedIndexes);
  // 直前のキーがミスなら、いま打つかなを揺らす（動きを減らす設定のときは CSS 側で止める）
  const justMissed = view.lastKey !== null && !view.lastKey.isCorrect;
  // CPU が試合のどこにいるか。自分と同じ語にいるときだけ、かなの上に ▼ を出す。
  // 違う語にいるときは、「CPU は 4 / 10 語目」の文で伝える
  const cpuAt = locateKana(cpuKana, session.course);
  const cpuOnThisWord = !calibrating && cpuAt.word === wordIndex;
  const cpu = cpuMarker(cpuAt.kana, cells.length);
  const cpuStatusText = calibrating
    ? m.calibratingStatus
    : cpuAt.finished
    ? m.cpuFinished
    : cpuStunned
      ? m.cpuStunnedStatus
      : cpuRushing
        ? m.cpuRushStatus
        : cpuOnThisWord
          ? ""
          : m.cpuWordStatus(`${cpuAt.word + 1} / ${topics.length}`);
  // CPU のカーソルの札。止まっている間は「ひるみ！」、加速している間は「加速！」（色ではなく文字で伝える）
  const cpuTag = cpuStunned ? m.cpuStunnedLabel : cpuRushing ? m.cpuRushLabel : m.cpuLabel;
  const cpuTagClass = cpuStunned ? styles.cpuStunnedTag : cpuRushing ? styles.cpuRushTag : styles.cpuName;
  // レースの進み具合の2行。done は打ち終えた語の数、current はいま打っている語（打ち切ったら -1）。
  // BATTLE RACE では、CPU の行の名前も「ひるみ！」「加速！」に変える。CPU が別の語にいて ▼ が見えないときも、
  // 攻撃や加速が効いていることが分かるようにするため（通常レースの見た目は変えない）
  const trackRows = [
    { id: "you", label: m.racePlayerLabel, done: wordIndex, current: wordIndex },
    {
      id: "cpu",
      label: mode === "battle" ? cpuTag : m.cpuLabel,
      done: calibrating ? 0 : cpuAt.finished ? topics.length : cpuAt.word,
      current: calibrating || cpuAt.finished ? -1 : cpuAt.word,
    },
  ] as const;
  // この回で成長する CPU の強さが決まったら、主なボタンを「成長する CPU に挑む」に変える
  const challenge = growth !== null && !growth.before.ready && growth.after.ready ? onChallengeGrowing : null;
  const pad = (value: number): string => String(value).padStart(2, "0");
  const counter = m.topicCounter(`${pad(wordIndex + 1)} / ${pad(topics.length)}`);

  return (
    <section className={styles.board} aria-label={m.boardLabel}>
      <GameHeader m={m}>
        <SoundToggle m={m} />
        <span className={styles.round}>{counter}</span>
        {mode === "battle" ? <span className={styles.battleTag}>{m.battleTag}</span> : null}
        <span className={styles.categoryTag}>{categoryName(topic.category, m)}</span>
        <span className={styles.rival}>
          <span className={styles.vs}>{m.labelVs}</span>
          <span>{rivalName}</span>
          <span className={styles.rivalWpm}>{calibrating ? m.calibratingWpm : m.wpmValue(String(cpuPace.wpm))}</span>
        </span>
      </GameHeader>

      {view.finished && view.result !== null ? (
        // 打ち切ったら、盤面の代わりに結果の画面を出す（README の「結果」）。ボタンは右下に置く
        <ResultPanel
          result={view.result}
          m={m}
          growth={growth}
          storageFailed={storageFailed}
          headlineId={resultHeadlineId}
          actions={
            <>
              {/* README の並び: もう一度・設定に戻る（枠だけ。README の「速さを変える」）、次のお題（塗り）。主なボタンは「次のお題」1つのまま */}
              <button type="button" className={buttonStyles.button} onClick={onRetry}>
                {m.retryButton}
              </button>
              <button type="button" className={buttonStyles.button} onClick={onChangeSpeed}>
                {m.changeSpeedButton}
              </button>
              <button
                type="button"
                ref={nextButtonRef}
                aria-describedby={`${resultHeadlineId}-word ${resultHeadlineId}-message ${resultHeadlineId}-reasons`}
                className={`${buttonStyles.button} ${buttonStyles.primary}`}
                onClick={challenge ?? onNext}
              >
                {challenge === null ? m.nextButton : m.challengeGrowingButton}
              </button>
            </>
          }
        />
      ) : (
        <div className={styles.stage}>
          {/* カウントダウン。数字が出ないときも高さを取っておき、下のお題が上下に動かないようにする。
              動き（拡大・フェード）は付けていないので、「動きを減らす」設定でも見え方は同じ */}
          <div className={styles.countdownRow}>
            <p className={styles.countdown} aria-live="polite">
              {countdown === null ? "" : countdown === "go" ? m.countdownGo : countdown}
            </p>
            {/* 下の段が動かないよう、カウントダウンの数字の横に重ねて置く。打ち始めたら消す */}
            {growthNews !== null && countdown !== null && countdown !== "go" ? (
              <p className={styles.growthNews}>
                {growthNews.from === null
                  ? m.growthNewsStarted(String(growthNews.to))
                  : m.growthNews(String(growthNews.from), String(growthNews.to))}
              </p>
            ) : null}
          </div>
          {/*
            レースの進み具合。上があなた、下が CPU。10語を10マスで見せ、打ち終えた語は塗り、いま打っている語は枠にする。
            色だけでなく「塗り / 枠 / 空き」の形でも見分けられる。読み上げでは、下の状態の文（CPU は ◯ 語目）で伝える
          */}
          <div className={styles.track} aria-hidden="true">
            {trackRows.map((row) => (
              <div key={row.id} className={`${styles.trackRow} ${row.id === "cpu" ? styles.trackCpu : styles.trackYou}`}>
                <span className={styles.trackLabel}>{row.label}</span>
                <span className={styles.trackCells}>
                  {topics.map((item, index) => (
                    <span
                      key={item.id}
                      className={
                        index < row.done ? styles.trackDone : index === row.current ? styles.trackCurrent : styles.trackRest
                      }
                    />
                  ))}
                </span>
              </div>
            ))}
          </div>
          {/* BATTLE RACE だけ: コンボ（あと何語で攻撃か）とガード（加速攻撃の予告と結果）の1段 */}
          {mode === "battle" ? (
            <BattleBar
              m={m}
              state={battle}
              wordIndex={wordIndex}
              attackFlash={attackFlash}
              cpuRushing={cpuRushing}
              cpuFinished={cpuAt.finished}
              rushApplied={rushes.length > 0}
            />
          ) : null}
          {/* お題のすぐ上の行。BATTLE RACE では、攻撃やガードが起きた瞬間に、TARGET の札に重ねて知らせを大きく出す（battleCallout.ts）。
              目線の近くで気づけるようにするため。前はお題の文字に重ねていたが、打つ語が隠れるのでこの行に移した（2026-12-30）。
              札に重ねるだけなので、ほかの段は動かない。
              読み上げは上の COMBO と GUARD の段が受け持つので、ここは読み上げない（同じ内容を二重に読まないため） */}
          <div className={styles.targetRow}>
            <p className={styles.targetTag}>{m.labelTarget}</p>
            {mode === "battle" && callout !== null ? (
              <p key={callout.id} className={`${styles.callout} ${styles[`callout_${callout.kind}`]}`} aria-hidden="true">
                {calloutText(callout.kind, m)}
              </p>
            ) : null}
          </div>
          {/* お題の見出しは、英語モードでも日本語（「正社員」など）。ページの lang="ja" のままでよい */}
          <p className={styles.text}>{topic.text}</p>
          {/*
            かなの列。かなごとに縦3段（README）。上の段に CPU の ▼ とミスの ✕、まん中にかな、下の段に弱点の ◆。
            段を分けて、✕・▼・枠・下線・◆ が重ならないようにする。かなの文字は光らせない
          */}
          {/* 英語は1文字が細いので、マスを詰める（readingEn）。かなの幅のままだと「g o l d」のように離れ、語の切れ目が分かりにくい */}
          {/* マスの数を CSS に渡す。入りきらないときは、折り返さずにマスと文字を縮める（TypingBoard.module.css の .reading） */}
          <p
            className={kit.language === "en" ? `${styles.reading} ${styles.readingEn}` : styles.reading}
            // 打つ文字の列の言語を伝える。ページ全体は lang="ja" なので、付けないと読み上げソフトが英語の語を日本語の声で読む
            lang={kit.language}
            style={{ "--cells": cells.length } as CSSProperties}
          >
            {cells.map((cell, index) => {
              const shaking = justMissed && cell.state === "current";
              return (
                <span
                  // 揺れているかなは、ミスのたびに key を変えて作り直す。
                  // こうしないと、2回目以降のミスでアニメーションが再生されない
                  key={shaking ? `${index}-miss-${view.missCount}` : `${index}`}
                  className={styles.column}
                >
                  {/* 上の段。見た目の目印なので読み上げない（ミスは下の状態の文、CPU は「CPU ゴール」の文で伝える） */}
                  <span className={styles.laneTop} aria-hidden="true">
                    <span className={styles.cpuSlot}>
                      {cpuOnThisWord && index === cpu.index ? (
                        // CPU のカーソル。「CPU」の文字と ▼（自分の枠とは形で見分ける）。
                        // 動くたびに key を変えて作り直し、横から入る小さな動きを毎回やり直す
                        // （動きを減らす設定のときは CSS 側で止め、パッと移る）
                        <span
                          key={`cpu-${cpuKana}`}
                          className={cpuStunned ? `${styles.cpuMarker} ${styles.cpuStunned}` : styles.cpuMarker}
                        >
                          {/* 止まっている間は「CPU」の代わりに「ひるみ！」、加速している間は「加速！」の札を出す */}
                          <span className={cpuTagClass}>{cpuTag}</span>
                          <span className={styles.cpuArrow}>▼</span>
                        </span>
                      ) : null}
                    </span>
                    <span className={styles.missSlot}>{cell.missed ? "✕" : ""}</span>
                  </span>
                  {/* 英語の空白は、見えるように ␣ の印にする（色の薄い印。打つキーは空白のまま） */}
                  <span className={cellClassName(cell, shaking)}>
                    {cell.char === " " ? <span className={styles.spaceMark}>␣</span> : cell.char}
                  </span>
                  {/* 下の段。弱点の印 ◆（色ではなく形で伝える。読み上げでは、下の説明の文で伝える） */}
                  {/* 使い切った後は ◇（中が空）にして薄くする。色だけでなく形でも変わる */}
                  <span className={weakSpent ? `${styles.laneBottom} ${styles.weakSpent}` : styles.laneBottom} aria-hidden="true">
                    {weakIndexes.has(index) ? (weakSpent ? "◇" : "◆") : ""}
                  </span>
                </span>
              );
            })}
          </p>
          {/*
            日本語だけ: 打つローマ字の行（2026-11-29）。打てた分は水色、いま打つキーは枠、この先は薄く出す。
            「げ」が g と e の2打だと、打つ前に分かるようにする（おぐこうの試遊で「キーの判定が分かりづらい」）。
            ミスした直後は、いま打つキー（＝正しいキー）を橙の枠にして揺らす。読み上げは NEXT KEY と状態の文で伝える
          */}
          {kit.language === "ja" && (view.romajiTyped !== "" || view.romajiRest !== "") ? (
            <p className={styles.romaji} aria-hidden="true">
              <span className={styles.romajiTyped}>{view.romajiTyped}</span>
              {view.romajiRest === "" ? null : (
                <span
                  key={justMissed ? `miss-${view.missCount}` : "current"}
                  className={justMissed ? `${styles.romajiCurrent} ${styles.romajiMiss}` : styles.romajiCurrent}
                >
                  {view.romajiRest.charAt(0)}
                </span>
              )}
              <span className={styles.romajiRest}>{view.romajiRest.slice(1)}</span>
            </p>
          ) : null}
          {/* 説明は、試合のどこかに弱点があれば、語が変わっても出したままにする（文の出し入れで画面が上下に動かないように） */}
          {hasWeakPoints ? (
            // 使い切ったら文も変える。読み上げにも伝わるよう aria-live にする（文の入れ替えは1試合に1回だけ）
            <p className={styles.weakLegend} aria-live="polite">
              <span className={weakSpent ? `${styles.weakLegendMark} ${styles.weakSpent}` : styles.weakLegendMark} aria-hidden="true">
                {weakSpent ? "◇" : "◆"}
              </span>
              {weakSpent
                ? m.weakSpentLegend
                : m.weakLegend(shownWeakKeys.map((key) => describeKey(key, m).toUpperCase()).join("・"))}
            </p>
          ) : null}
          {/*
            お知らせの1段（2026-11-29）。左に自分のキーの判定（OK・ミスと正しいキー・IME の知らせ）、右に CPU の様子。
            前は2段に分けていたが、盤面の下に文の段が続いて読みにくかったので1段にまとめた。
            読み上げは、それぞれの文が変わったときに別々に伝わるよう、aria-live を分けたままにする
          */}
          <div className={styles.notice}>
            <p className={isWarningStatus({ finished: view.finished, imeOn, capsLockOn }) ? `${styles.status} ${styles.statusWarn}` : styles.status} aria-live="polite">
              {statusMessage(view, race, imeOn, capsLockOn, m)}
            </p>
            <p className={styles.cpuStatus} aria-live="polite">
              {cpuStatusText}
            </p>
          </div>

          {/* 下: 左に NEXT KEY（水色の塗りの大きなキー）、右に MISS と WEAK HIT の数 */}
          <div className={styles.dock}>
            <div className={styles.nextKey}>
              <span className={styles.dockLabel}>{m.labelNextKey}</span>
              {/* 読み上げでは「次のキー: k」と伝わるよう、見えない文字で項目名を添える */}
              <span className={styles.visuallyHidden}>{m.nextKeyLabel}</span>
              {/* キーの絵は刻印と同じく大文字で見せるので、英語の大文字は「SHIFT +」を添えて小文字と見分ける */}
              {view.nextKey !== null && /^[A-Z]$/.test(view.nextKey) ? (
                <span className={styles.shiftHint}>{m.shiftHint}</span>
              ) : null}
              <kbd className={styles.nextKeyCap}>
                {view.nextKey === null ? m.nextKeyNone : describeKey(view.nextKey, m)}
              </kbd>
              <span className={styles.typingInProgress}>
                {/* 日本語の打ちかけは、かなの下のローマ字の行で見えるので、ここには出さない（2026-11-29） */}
                {view.typedInCurrentKana !== "" && kit.language !== "ja" ? m.typingInProgress(view.typedInCurrentKana) : ""}
              </span>
            </div>
            <dl className={styles.counts}>
              <div className={styles.count}>
                <dt className={styles.dockLabel}>{m.labelMiss}</dt>
                <dd className={styles.countValue}>{view.missCount}</dd>
              </div>
              <div className={styles.count}>
                <dt className={styles.dockLabel}>{m.labelWeakHit}</dt>
                <dd className={styles.countValue}>{weakHits}</dd>
              </div>
            </dl>
          </div>

          {/* IME の注意は、試合の1キー目を押すまでだけ出す（打ち始めたら要らないので消して、画面の文を減らす。2026-11-29）。
              IME がオンのまま打ったときは、お知らせの段で別に伝える。盤面のいちばん下なので、消えても上の段は動かない */}
          {wordIndex === 0 && view.lastKey === null ? <p className={styles.hint}>{m.imeHint}</p> : null}
        </div>
      )}
    </section>
  );
}
