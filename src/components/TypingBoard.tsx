"use client";

// 盤面。お題を表示し、押されたキーをエンジンに渡して、結果を見せる。
// 判定はエンジン（src/engines/）の仕事。ここでは判定を書かない。
// 正誤は色だけに頼らず、下線（打てた）・枠（いま打つ）・✕印と点線（ミス）でも伝える。
// 盤面を作るたびに 3・2・1 のカウントダウンをして、0 から打てるようにする。流れの決まりは src/lib/raceFlow.ts。

import { useCallback, useEffect, useRef, useState } from "react";
import { basicStrokeProgress } from "@/engines/japanese/basicStrokes";
import { JapaneseEngine } from "@/engines/japanese/japaneseEngine";
import {
  cpuFinishMs,
  cpuKanaAt,
  cpuNextChangeMs,
  isCpuStunnedAt,
  stunEndsInMs,
  stunIntervals,
  type CpuPace,
  type StunInterval,
} from "@/lib/cpuRival";
import { WEAK_POINT_STUN_MS } from "@/lib/cpuSpeed";
import { raceResult, type RaceResult } from "@/lib/raceResult";
import { EmptyReadingError, UnsupportedCharacterError } from "@/engines/japanese/errors";
import { createKeystrokeLog, shouldJudgeKey } from "@/lib/keystrokeLog";
import type { GrowthChange } from "@/lib/growingCpu";
import { categoryName, describeKey, getMessages, type Messages } from "@/lib/messages";
import { addMissedIndex, buildReadingCells, cpuMarker, type ReadingCell } from "@/lib/readingView";
import { topMissedKeys } from "@/lib/missKeys";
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
import { weakHitsOnKey, weakKanaIndexes } from "@/lib/weakPoints";
import { computeStats } from "@/lib/stats";
import type { Topic } from "@/lib/topics";
import type { KeystrokeLog } from "@/types/typing";
import { GameHeader } from "./GameHeader";
import { ResultPanel, type ResultData } from "./ResultPanel";
import buttonStyles from "./GameButton.module.css";
import styles from "./TypingBoard.module.css";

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
}

type Session =
  | {
      readonly ok: true;
      readonly engine: JapaneseEngine;
      readonly view: BoardView;
      /** CPU が進む道筋。基本の打ち方で、1キーごとの「打ち切ったかなの数」（basicStrokes.ts） */
      readonly cpuStrokes: readonly number[];
    }
  | { readonly ok: false; readonly message: string };

/** ミスの記録（エンジンは持っていないので、画面側で積み上げる） */
interface MissRecord {
  readonly missedIndexes: ReadonlySet<number>;
  readonly missCount: number;
}

const NO_MISSES: MissRecord = { missedIndexes: new Set<number>(), missCount: 0 };

function snapshot(engine: JapaneseEngine, lastKey: LastKey | null, misses: MissRecord): BoardView {
  const progress = engine.getProgress();
  return {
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

/** エンジンを作ってお題をセットする。お題が悪いときは、型のあるエラーを画面用の文に直す */
function createSession(topic: Topic, m: Messages): Session {
  const engine = new JapaneseEngine();
  try {
    engine.start(topic.text, topic.reading);
  } catch (error: unknown) {
    if (error instanceof EmptyReadingError || error instanceof UnsupportedCharacterError) {
      return { ok: false, message: m.topicUnusable(error.message) };
    }
    // 想定外のエラーは握りつぶさず、そのまま投げる
    throw error;
  }
  // エンジンがお題を受け付けた後なので、ここで読みのエラーは起きない。
  // 起きるのはエンジンの不具合（BasicStrokeError）だけなので、握りつぶさずにそのまま投げる
  const cpuStrokes = basicStrokeProgress(topic.reading);
  return { ok: true, engine, view: snapshot(engine, null, NO_MISSES), cpuStrokes };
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

function statusMessage(view: BoardView, race: RaceState, m: Messages): string {
  if (view.finished) {
    return m.done;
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
  return view.lastKey.isCorrect ? m.keyCorrect(shown) : m.keyMiss(shown);
}

interface TypingBoardProps {
  readonly topic: Topic;
  /** いま何問目かの表示（「ROUND 03 / 25」など） */
  readonly counter: string;
  /** 相手の CPU の名前（「ふつう」「成長する CPU」など。ヘッダーの「VS …」に出す） */
  readonly rivalName: string;
  /** 「もう一度（同じお題）」ボタンが押されたときに呼ぶ */
  readonly onRetry: () => void;
  /** 「次のお題」ボタンが押されたときに呼ぶ */
  readonly onNext: () => void;
  /** 「速さを変える」ボタンが押されたときに呼ぶ（スタート画面に戻る） */
  readonly onChangeSpeed: () => void;
  /** CPU ライバルの動き方（速さと、1キー目を押すまでの時間）。親で useMemo して、同じ値なら同じものを渡す */
  readonly cpuPace: CpuPace;
  /** 打ち切ったときに呼ぶ（記録の保存に使う）。キーを処理している最中に1回だけ呼ぶ */
  readonly onFinished: (play: FinishedPlay) => void;
  /** この回で成長する CPU がどう変わったか（親が記録を保存した後に渡す）。それまでは null */
  readonly growth: GrowthChange | null;
  /** ブラウザ内に記録を保存できなかったか */
  readonly storageFailed: boolean;
  /** 苦手キー（多くて3つ。weakKeys.ts）。空なら弱点の印を出さない */
  readonly weakKeys: readonly string[];
}

export function TypingBoard({ topic, counter, rivalName, onRetry, onNext, onChangeSpeed, cpuPace, onFinished, growth, storageFailed, weakKeys }: TypingBoardProps) {
  // 文言は辞書から引く（直書きしない）。言語の切り替えを作るまでは日本語
  const m = getMessages();
  // 最初の1回だけ作る。再描画のたびに作り直さない
  const [session] = useState<Session>(() => createSession(topic, m));
  const [view, setView] = useState<BoardView | null>(session.ok ? session.view : null);
  // 弱点のかなの位置。盤面を作ったときに1回だけ決める（打っている途中や、保存の後に印が変わらないように）
  const [weakIndexes] = useState<ReadonlySet<number>>(() =>
    session.ok ? weakKanaIndexes(topic.reading, weakKeys) : new Set<number>(),
  );
  const [shownWeakKeys] = useState<readonly string[]>(weakKeys);
  // 打鍵ログ。1打ごとに描き直す必要はないので、state ではなく ref（描き直しのきっかけにならない入れ物）に溜める
  const logsRef = useRef<KeystrokeLog[]>([]);
  // 最初に判定に回したキーを押した時刻（反応時間を測る）。ミスのキーでも、ここに入れる
  const firstKeyAtRef = useRef<PerfMs | null>(null);
  // 打ち切ったときにフォーカスを当てる「次のお題」ボタン
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const finished = view?.finished ?? false;

  // 競走の流れ（カウントダウン → 競走中 → 打ち切り）。盤面を作った瞬間にカウントダウンを始める。
  // 画面の表示には state を、キーの処理などの中では ref（いつも最新の値を読める入れ物）を使う。
  // キーの処理は最初に1回だけ登録するので、state を直接読むと、登録したときの古い値のままになるため
  const [race, setRace] = useState<RaceState>(() => startCountdown(perfNow()));
  const raceRef = useRef<RaceState>(race);
  const updateRace = useCallback((next: RaceState): void => {
    raceRef.current = next;
    setRace(next);
  }, []);
  // 盤面を作った直後は、カウントダウンの「3」
  const [countdown, setCountdown] = useState<CountdownDisplay>(3);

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
      setCountdown(countdownDisplay(next, now));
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
  const cpuStrokes = session.ok ? session.cpuStrokes : null;
  // C2: CPU が止まっている区間（弱点をミスなしで打つたびに増える）。キーの処理の中では ref の方を読む
  const [stuns, setStuns] = useState<readonly StunInterval[]>([]);
  const stunsRef = useRef<readonly StunInterval[]>([]);
  // 弱点を打った時刻（0 からのミリ秒）。ここから stunIntervals で区間を作り直す
  const stunStartsRef = useRef<number[]>([]);
  // 弱点をミスなしで打ち終えた回数（結果の「弱点ヒット」）。CPU がもうゴールしていた後の分も数える
  const weakHitCountRef = useRef(0);
  // 弱点ヒットの数を、打っている間も画面（WEAK HIT）に出すための写し。数えるのは上の ref
  const [weakHits, setWeakHits] = useState(0);
  // ミスしたかなの位置（キーの処理の中で「ミスなしで打ち終えたか」を見るため。表示用の view とは別に持つ）
  const missedKanaRef = useRef<Set<number>>(new Set<number>());
  // いま CPU が止まっているか（「ひるみ！」を出す）
  const [cpuStunned, setCpuStunned] = useState(false);
  // 競走中だけ CPU を動かす。0 の時刻からの経過時間で位置を計算し、次に動く時刻まで待つ（cpuNextChangeMs）。
  // タブを裏に回してタイマーが遅れても、戻ったときの計算で正しい位置に飛ぶ。
  // 自分が打ち切ったら止める。CPU のカーソルは、自分がゴールした瞬間の位置のまま残る
  const racingZeroAt = race.phase === "racing" ? race.zeroAt : null;
  useEffect(() => {
    if (racingZeroAt === null || cpuStrokes === null) {
      return;
    }
    let timerId: ReturnType<typeof setTimeout> | undefined;
    const tick = (): void => {
      const elapsedMs = elapsedMsBetween(racingZeroAt, perfNow());
      setCpuKana(cpuKanaAt(elapsedMs, cpuPace, cpuStrokes, stuns));
      setCpuStunned(isCpuStunnedAt(elapsedMs, stuns));
      // 次にかなが進む時刻と、止まり終わる時刻（「ひるみ！」を消す）の、早い方まで待つ
      const waits = [cpuNextChangeMs(elapsedMs, cpuPace, cpuStrokes, stuns), stunEndsInMs(elapsedMs, stuns)].filter(
        (wait): wait is number => wait !== null,
      );
      if (waits.length > 0) {
        timerId = setTimeout(tick, Math.min(...waits));
      }
    };
    // 弱点を打って止まる区間が増えたときも、ここからやり直して、すぐに止める
    timerId = setTimeout(tick, 0);
    return () => {
      clearTimeout(timerId);
    };
  }, [racingZeroAt, cpuStrokes, cpuPace, stuns]);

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
  // こうすると、Enter でも Space でもボタンが押せる（ブラウザ標準の動き）。自前で Enter を見る必要がない
  useEffect(() => {
    if (finished) {
      nextButtonRef.current?.focus();
    }
  }, [finished]);

  useEffect(() => {
    if (!session.ok) {
      return;
    }
    const { engine } = session;
    const onKeyDown = (event: KeyboardEvent): void => {
      // ショートカット（Ctrl+C など）は邪魔しない
      if (event.ctrlKey || event.metaKey || event.altKey) {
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
            { expectedKey, pressedKey: event.key, isCorrect: result.isCorrect, timestamp: Date.now() },
            logs[logs.length - 1] ?? null,
          ),
        );
      }

      // C2: 弱点のかなをミスなしで打ち終えたら、CPU を止める（おぐこう確定 2026-10-26）
      if (!result.isCorrect) {
        missedKanaRef.current.add(indexBeforeKey);
      }
      const hits = weakHitsOnKey(
        indexBeforeKey,
        engine.getProgress().completedKana,
        weakIndexes,
        missedKanaRef.current,
      );
      if (hits.length > 0 && atKey.phase === "racing") {
        weakHitCountRef.current += hits.length;
        setWeakHits(weakHitCountRef.current);
        // 止まり始める時刻も、キーを押した時刻（event.timeStamp）で決める。勝ち負けと同じ時計
        const hitAtMs = elapsedMsBetween(atKey.zeroAt, fromEventTime(event.timeStamp));
        const cpuTotalKana = session.cpuStrokes[session.cpuStrokes.length - 1] ?? 0;
        // CPU がもうゴールしていたら、止めない（タイムも変わらない）
        if (cpuKanaAt(hitAtMs, cpuPace, session.cpuStrokes, stunsRef.current) < cpuTotalKana) {
          stunStartsRef.current.push(hitAtMs);
          const nextStuns = stunIntervals(stunStartsRef.current, WEAK_POINT_STUN_MS);
          stunsRef.current = nextStuns;
          setStuns(nextStuns);
        }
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
        setCpuKana(cpuKanaAt(elapsedMs, cpuPace, session.cpuStrokes, stunsRef.current));
        setCpuStunned(false);
        // 勝ち負けも、同じ時計（0 の時刻と event.timeStamp）から決める。
        // 打てるのは競走中だけなので、ここでは必ず finished になっている
        if (finishedRace.phase === "finished") {
          race = raceResult(
            finishedRace.zeroAt,
            finishedRace.finishAt,
            // CPU のタイムには、ゴール前に実際に止まっていた時間を足す（重なりは二重に数えない）
            cpuFinishMs(cpuPace, session.cpuStrokes.length, stunsRef.current),
          );
          // 記録の保存は親に任せる。最初のキーの時刻は、打ち切ったキーより前に必ず入っている
          const firstKeyAt = firstKeyAtRef.current ?? finishedRace.finishAt;
          reactionMs = elapsedMsBetween(finishedRace.zeroAt, firstKeyAt);
          onFinished({
            durationMs: elapsedMs,
            reactionMs,
            logs: [...logsRef.current],
          });
        }
      }

      const lastKey: LastKey = { key: event.key, isCorrect: result.isCorrect };
      // エンジンの読み取りと成績の計算は、ここ（キーを処理した直後）で済ませる。
      // 下の更新関数の中で読むと、React が後で呼んだときに状態がずれるおそれがあるため
      const base: BoardView = {
        ...snapshot(engine, lastKey, NO_MISSES),
        // 結果は、打ち切ったときに一度だけ計算する
        result:
          race !== null
            ? {
                stats: computeStats(logsRef.current, elapsedMs, reactionMs),
                topMissKeys: topMissedKeys(logsRef.current),
                race,
                weak: weakIndexes.size > 0 ? { hits: weakHitCountRef.current, keys: shownWeakKeys } : null,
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
  }, [session, updateRace, cpuPace, onFinished, weakIndexes, shownWeakKeys]);

  if (!session.ok || view === null) {
    return (
      <section className={styles.board}>
        <p role="alert">{session.ok ? m.setupFailed : session.message}</p>
      </section>
    );
  }

  const cells = buildReadingCells(topic.reading, view.completedKana, view.missedIndexes);
  // 直前のキーがミスなら、いま打つかなを揺らす（動きを減らす設定のときは CSS 側で止める）
  const justMissed = view.lastKey !== null && !view.lastKey.isCorrect;
  const cpu = cpuMarker(cpuKana, cells.length);

  return (
    <section className={styles.board} aria-label={m.boardLabel}>
      <GameHeader m={m}>
        <span className={styles.round}>{counter}</span>
        <span className={styles.categoryTag}>{categoryName(topic.category, m)}</span>
        <span className={styles.rival}>
          <span className={styles.vs}>{m.labelVs}</span>
          <span>{rivalName}</span>
          <span className={styles.rivalWpm}>{m.wpmValue(String(cpuPace.wpm))}</span>
        </span>
      </GameHeader>

      {view.finished && view.result !== null ? (
        // 打ち切ったら、盤面の代わりに結果の画面を出す（README の「結果」）。ボタンは右下に置く
        <ResultPanel
          result={view.result}
          m={m}
          growth={growth}
          storageFailed={storageFailed}
          actions={
            <>
              {/* README の並び: もう一度・速さを変える（枠だけ）、次のお題（塗り）。主なボタンは「次のお題」1つのまま */}
              <button type="button" className={buttonStyles.button} onClick={onRetry}>
                {m.retryButton}
              </button>
              <button type="button" className={buttonStyles.button} onClick={onChangeSpeed}>
                {m.changeSpeedButton}
              </button>
              <button
                type="button"
                ref={nextButtonRef}
                className={`${buttonStyles.button} ${buttonStyles.primary}`}
                onClick={onNext}
              >
                {m.nextButton}
              </button>
            </>
          }
        />
      ) : (
        <div className={styles.stage}>
          {/* カウントダウン。数字が出ないときも高さを取っておき、下のお題が上下に動かないようにする。
              動き（拡大・フェード）は付けていないので、「動きを減らす」設定でも見え方は同じ */}
          <p className={styles.countdown} aria-live="polite">
            {countdown === null ? "" : countdown === "go" ? m.countdownGo : countdown}
          </p>
          <p className={styles.targetTag}>{m.labelTarget}</p>
          <p className={styles.text}>{topic.text}</p>
          {/*
            かなの列。かなごとに縦3段（README）。上の段に CPU の ▼ とミスの ✕、まん中にかな、下の段に弱点の ◆。
            段を分けて、✕・▼・枠・下線・◆ が重ならないようにする。かなの文字は光らせない
          */}
          <p className={styles.reading}>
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
                      {index === cpu.index ? (
                        // CPU のカーソル。「CPU」の文字と ▼（自分の枠とは形で見分ける）。
                        // 動くたびに key を変えて作り直し、横から入る小さな動きを毎回やり直す
                        // （動きを減らす設定のときは CSS 側で止め、パッと移る）
                        <span
                          key={`cpu-${cpuKana}`}
                          className={cpuStunned ? `${styles.cpuMarker} ${styles.cpuStunned}` : styles.cpuMarker}
                        >
                          {/* 止まっている間は「CPU」の代わりに「ひるみ！」の札を出す（色ではなく文字で伝える） */}
                          <span className={cpuStunned ? styles.cpuStunnedTag : styles.cpuName}>
                            {cpuStunned ? m.cpuStunnedLabel : m.cpuLabel}
                          </span>
                          <span className={styles.cpuArrow}>▼</span>
                        </span>
                      ) : null}
                    </span>
                    <span className={styles.missSlot}>{cell.missed ? "✕" : ""}</span>
                  </span>
                  <span className={cellClassName(cell, shaking)}>{cell.char}</span>
                  {/* 下の段。弱点の印 ◆（色ではなく形で伝える。読み上げでは、下の説明の文で伝える） */}
                  <span className={styles.laneBottom} aria-hidden="true">
                    {weakIndexes.has(index) ? "◆" : ""}
                  </span>
                </span>
              );
            })}
          </p>
          {weakIndexes.size > 0 ? (
            <p className={styles.weakLegend}>
              <span className={styles.weakLegendMark} aria-hidden="true">
                ◆
              </span>
              {m.weakLegend(shownWeakKeys.map((key) => describeKey(key, m).toUpperCase()).join("・"))}
            </p>
          ) : null}
          <p className={styles.cpuStatus} aria-live="polite">
            {cpu.finished ? m.cpuFinished : cpuStunned ? m.cpuStunnedStatus : ""}
          </p>
          <p className={styles.status} aria-live="polite">
            {statusMessage(view, race, m)}
          </p>

          {/* 下: 左に NEXT KEY（水色の塗りの大きなキー）、右に MISS と WEAK HIT の数 */}
          <div className={styles.dock}>
            <div className={styles.nextKey}>
              <span className={styles.dockLabel}>{m.labelNextKey}</span>
              {/* 読み上げでは「次のキー: k」と伝わるよう、見えない文字で項目名を添える */}
              <span className={styles.visuallyHidden}>{m.nextKeyLabel}</span>
              <kbd className={styles.nextKeyCap}>
                {view.nextKey === null ? m.nextKeyNone : describeKey(view.nextKey, m)}
              </kbd>
              <span className={styles.typingInProgress}>
                {view.typedInCurrentKana !== "" ? m.typingInProgress(view.typedInCurrentKana) : ""}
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

          <p className={styles.hint}>{m.imeHint}</p>
        </div>
      )}
    </section>
  );
}
