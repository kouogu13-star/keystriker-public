"use client";

// ゲーム全体。画面の流れ（スタート前 / プレイ中、何問目か、同じお題の何回目か）と、CPU の速さを持ち、
// スタート画面か盤面（TypingBoard）のどちらかを出す。
// 流れの決まりそのものは src/lib/gameFlow.ts の純粋関数にあり、ここはそれを呼ぶだけ。
// 打ち切った回の記録も、ここで保存する（保存の窓口 SessionRepository を通す。中身は localStorage）。

import { useCallback, useEffect, useMemo, useReducer, useState, useSyncExternalStore } from "react";
import { DEFAULT_CPU_CHOICE, needsCalibration, paceForChoice, sessionCpuFor, type CpuChoice } from "@/lib/cpuChoice";
import { growingCpuFrom, growthJourneyOf, growthNewsOf, growthSkipReason, type GrowthChange, type GrowthNews } from "@/lib/growingCpu";
import { FIRST_BATTLE, isNewcomer } from "@/lib/firstBattle";
import { INITIAL_GAME_STATE, nextGameState, type GameAction, type GameState } from "@/lib/gameFlow";
import { kitFor } from "@/lib/languageKit";
import { getLanguage, getServerLanguage, setLanguage, subscribeLanguage } from "@/lib/languagePreference";
import { createBrowserSessionRepository } from "@/lib/localSessionRepository";
import { matchSeed, pickPracticeItems, recentTopicIds, type PickHints } from "@/lib/match";
import { rankOf } from "@/lib/matchRecord";
import { cpuSpeedName, getMessages } from "@/lib/messages";
import { prepareSound } from "@/lib/sound";
import { classifyStorageError, nextStorageFailed } from "@/lib/storageStatus";
import { buildSessionRecord, createSessionId, type FinishedPlay } from "@/lib/sessionRecord";
import { TOPICS, topicsFor } from "@/lib/topics";
import { practiceKeysFrom, weakKeysFrom } from "@/lib/weakKeys";
import type { GameMode, SessionRecord } from "@/types/typing";
import { RecordScreen } from "./RecordScreen";
import { StartScreen } from "./StartScreen";
import { TypingBoard } from "./TypingBoard";

/**
 * useReducer に渡す形（状態と操作だけを受け取る）に合わせる。お題の数はここで固定して渡す。
 * 日本語と英語のお題は同じ数（各100）なので、日本語の数を渡す（topicsEnglish.test.ts で同じ数か確かめている）
 */
function reducer(state: GameState, action: GameAction): GameState {
  return nextGameState(state, action, TOPICS.length);
}

const NO_HINTS: PickHints = { practiceKeys: [], avoidIds: [] };

/** 記録から、次の試合の語を選ぶ手がかりを作る */
function hintsFrom(records: readonly SessionRecord[] | null): PickHints {
  const loaded = records ?? [];
  return {
    practiceKeys: practiceKeysFrom(loaded),
    avoidIds: recentTopicIds(loaded.map((record) => record.topicId)),
  };
}

export function TypingGame() {
  const m = getMessages();
  const [state, dispatch] = useReducer(reducer, INITIAL_GAME_STATE);
  // 選んだ CPU。ここ（スタート画面と盤面の親）で持つので、「速さを変える」で戻っても、選んだものを覚えている。
  // null は「まだ自分で選んでいない」。そのあいだは DEFAULT_CPU_CHOICE（成長する CPU）を選んでおく
  const [pickedChoice, setPickedChoice] = useState<CpuChoice | null>(null);

  // 保存の窓口は1回だけ作る。作るときにはまだ localStorage に触らない（サーバーで画面を作るときにも動くように）
  const [repository] = useState(createBrowserSessionRepository);
  // 保存した記録（古い順）。null は読み込み中
  const [records, setRecords] = useState<readonly SessionRecord[] | null>(null);
  // ブラウザ内に読み書きできなかったか（シークレットウィンドウの設定など）
  const [storageFailed, setStorageFailed] = useState(false);
  // いまの盤面で打ち切った回の、成長する CPU の変わり方。保存し終えたら入れ、盤面が変わるときに空にする
  const [growth, setGrowth] = useState<GrowthChange | null>(null);
  // 前の試合で CPU が育ったことの知らせ。次の試合のカウントダウンの間だけ出す
  const [growthNews, setGrowthNews] = useState<GrowthNews | null>(null);
  // 何試合目か（0 始まり）。「次の試合」でだけ進む。試合の10語を選ぶ種に使う（下の matchTopics）
  const [matchCount, setMatchCount] = useState(0);
  // スタート前に RECORD 画面（記録の推移）を開いているか。スタート画面からだけ開ける
  const [showRecords, setShowRecords] = useState(false);
  // RECORD 画面から戻ったときは、スタート画面で「記録を見る」にフォーカスを戻す。
  // 「スタート」に戻すと、キーボードだけで操作する人が続けて Enter を押したときに、試合が始まってしまうため
  // （Claude Code のレビュー 9ca3b41 の「低」）。試合から戻ったときと、最初に開いたときは「スタート」
  const [focusRecordsButton, setFocusRecordsButton] = useState(false);
  const openRecords = useCallback(() => setShowRecords(true), []);
  const closeRecords = useCallback(() => {
    setShowRecords(false);
    setFocusRecordsButton(true);
  }, []);
  // 打つ言葉（日本語 / 英語）。スタート画面のヘッダーで選び直せる。前に選んだ言葉は languagePreference.ts が覚えている
  // （サーバーで画面を作るときは日本語。ブラウザで読み直して、選んだ言葉に変わる）
  const language = useSyncExternalStore(subscribeLanguage, getLanguage, getServerLanguage);
  // 語を選ぶときに考えに入れる苦手キーと直前の語。試合の途中や結果の画面で記録が増えても、次の試合まで変えない
  const [pickHints, setPickHints] = useState<PickHints | null>(null);
  // 試合の種類（通常レース / BATTLE RACE、2026-11-23）。スタート画面で選ぶ。ここで持つので、「速さを変える」で戻っても覚えている
  const [mode, setMode] = useState<GameMode>("race");
  // ページを開いてから、一度でも試合を始めたか（初めての人の画面を出すかどうかに使う。firstBattle.ts）
  const [startedOnce, setStartedOnce] = useState(false);

  /**
   * 保存・読み込みの失敗を受け取る。保存できない失敗なら「保存できない」の注意を出す。
   * 想定外のエラーは、コンソールに出して残す。Promise（後で結果が出る処理）の中で投げ直しても、
   * 画面にもどこにも出ずに消えてしまうため（見直しで見つけた点）
   */
  const handleStorageError = useCallback((error: unknown): void => {
    const result = classifyStorageError(error);
    setStorageFailed((current) => nextStorageFailed(current, result));
    if (result === "unexpectedError") {
      console.error("記録の保存・読み込みで、想定外のエラーが起きた", error);
    }
  }, []);

  // 画面が出た後に、記録を読み込む（localStorage はブラウザでしか使えないため）
  useEffect(() => {
    repository
      .findAll()
      .then((loaded) => setRecords(loaded))
      .catch((error: unknown) => {
        // 読めないときは、記録0件として遊べるようにする
        setRecords([]);
        handleStorageError(error);
      });
  }, [repository, handleStorageError]);

  // 子に渡す関数を使い回す（毎回作り直すと、子の useEffect が無駄に動くことがあるため）
  // 盤面を作り直すときは、前の回の「成長する CPU の変わり方」を消す（新しい結果に古い数字が出ないように）
  // 「もう一度」「次のお題」も、押した操作の中で音の準備を済ませる（スタートと同じ理由。prepareSound）
  const retry = useCallback(() => {
    prepareSound();
    setGrowthNews(growthNewsOf(growth));
    setGrowth(null);
    dispatch({ type: "retry" });
  }, [growth]);
  const next = useCallback(() => {
    prepareSound();
    setGrowthNews(growthNewsOf(growth));
    setGrowth(null);
    setMatchCount((count) => count + 1);
    setPickHints(hintsFrom(records));
    dispatch({ type: "next" });
  }, [records, growth]);
  // 固定の速さで遊んでいて、成長する CPU の強さが決まった回の結果から、そのまま成長する CPU との試合に進む（2026-12-29）。
  // 前は「次の試合」を押す限りずっと同じ速さのままで、いちばんの売りに気づかない人が出ていた
  const challengeGrowing = useCallback(() => {
    setPickedChoice("growing");
    next();
  }, [next]);
  const changeSpeed = useCallback(() => dispatch({ type: "changeSpeed" }), []);
  const choice: CpuChoice = pickedChoice ?? DEFAULT_CPU_CHOICE;
  // スタートを押したら、そのとき選ばれていたものを「自分で選んだもの」として固定する。
  // 記録が増えて既定の選択が「成長する CPU」に変わっても、「速さを変える」で戻ったときは直前のままにするため
  // （Phase 1.5 の決まりを変えない。おぐこう確定 2026-10-23）
  const startWith = useCallback((startChoice: CpuChoice) => {
    // 音の準備は重いので、カウントダウンの前（スタートを押した操作の中）で済ませる。0 の瞬間に固まらないように
    prepareSound();
    setFocusRecordsButton(false);
    setPickedChoice(startChoice);
    setStartedOnce(true);
    setGrowth(null);
    setGrowthNews(null);
    // 最初の試合の語は、スタートを押したときの記録で決める。「速さを変える」で戻ってきたときは、同じ10語のまま
    setPickHints((current) => current ?? hintsFrom(records));
    dispatch({ type: "start" });
  }, [records]);
  const start = useCallback(() => startWith(choice), [startWith, choice]);
  // はじめてのバトル。種類と相手を決めるのと始めるのを、1つの操作で行う（選んでから start を呼ぶと、start が前の選択のまま始めてしまう）。
  // 種類と相手は選んだものとして残るので、「次の試合」でも、設定に戻ったときも、同じバトルを続けられる
  const startFirstBattle = useCallback(() => {
    setMode(FIRST_BATTLE.mode);
    startWith(FIRST_BATTLE.choice);
  }, [startWith]);
  // 成長する CPU のいまの強さ（記録を読み込み中は null）。記録を保存するたびに計算し直す
  const growing = useMemo(() => (records === null ? null : growingCpuFrom(records)), [records]);
  const journey = useMemo(() => (records === null ? null : growthJourneyOf(records)), [records]);
  // 苦手キー（最近20回の記録から。多くて3つ）。盤面は作ったときの値で弱点の印を決める
  const weakKeys = useMemo(() => weakKeysFrom(records ?? []).map((weak) => weak.key), [records]);
  // CPU の動き方も使い回す。毎回新しいオブジェクトを渡すと、盤面の CPU のタイマーが描き直しのたびにやり直しになるため。
  // 記録が保存されて成長する CPU が強くなると、次に作る盤面（もう一度・次のお題）から新しい速さで走る
  const cpuPace = useMemo(
    () => paceForChoice(choice, growing ?? { ready: false, remaining: 0 }),
    [choice, growing],
  );

  // 1試合の10語。何試合目か（matchCount）と、画面を開いたときに決めた種から選ぶ。
  // 「もう一度」と「速さを変える」は数が同じなので同じ10語、「次の試合」は数が進むので別の10語になる。
  // 前は gameFlow の topicIndex を使っていたが、これはお題の数（25）で一周するので、
  // 26試合目から1試合目と同じ10語の並びに戻っていた（2026-11-13 に見つけた）。一周しない数を別に持つ
  const [seedBase] = useState(() => Math.floor(Math.random() * 1_000_000_000));
  // 種の決め方は match.ts の matchSeed に切り出して、単体テストで確かめる
  const matchTopics = useMemo(
    () =>
      pickPracticeItems(topicsFor(language), matchSeed(seedBase, matchCount), pickHints ?? NO_HINTS, (topic) =>
        kitFor(language).typedKeys(topic.reading),
      ),
    [seedBase, matchCount, language, pickHints],
  );
  // 記録に残す「何を打ったか」。試合の10語の id をつないだもの
  const topicId = state.phase === "ready" ? null : matchTopics.map((item) => item.id).join(",");

  // 打ち切った回を保存し、保存できたら記録を読み直す。前と後の成長する CPU を比べて、結果の欄に渡す
  const saveFinishedPlay = useCallback(
    (play: FinishedPlay): void => {
      if (topicId === null) {
        return;
      }
      const record = buildSessionRecord(play, {
        id: createSessionId(),
        language,
        topicId,
        cpu: sessionCpuFor(choice, play.cpuPace ?? cpuPace),
        playedAt: Date.now(),
        // BATTLE RACE の回だけ、記録に試合の種類を残す（通常レースの記録の形は今までと同じ）
        mode,
      });
      const before = growingCpuFrom(records ?? []);
      repository
        .save(record)
        .then(() => repository.findAll())
        .then((saved) => {
          // 保存できたので、前に失敗して出していた「保存できない」の注意は消す
          setStorageFailed((current) => nextStorageFailed(current, "succeeded"));
          setRecords(saved);
          setGrowth({ before, after: growingCpuFrom(saved), skipped: growthSkipReason(record),
            journey: growthJourneyOf(saved),
            rank: { before: rankOf(records ?? []), after: rankOf(saved) } });
        })
        .catch(handleStorageError);
    },
    [topicId, language, choice, cpuPace, records, repository, handleStorageError, mode],
  );

  if (TOPICS.length === 0) {
    // お題が0個のとき（データの作り間違い）。何も打てないことを伝える
    return <p role="alert">{m.noTopics}</p>;
  }

  if (state.phase === "ready" && showRecords) {
    return <RecordScreen m={m} records={records} onBack={closeRecords} storageFailed={storageFailed} />;
  }

  if (state.phase === "ready") {
    return (
      <StartScreen
        m={m}
        onStart={start}
        onStartFirstBattle={startFirstBattle}
        newcomer={isNewcomer(records, startedOnce)}
        choice={choice}
        onChoiceChange={setPickedChoice}
        growing={growing}
        journey={journey}
        storageFailed={storageFailed}
        onOpenRecords={openRecords}
        focusRecordsButton={focusRecordsButton}
        language={language}
        onLanguageChange={setLanguage}
        mode={mode}
        onModeChange={setMode}
      />
    );
  }

  return (
    <TypingBoard
      // key に「何試合目」と「何回目」を入れる。どちらかが変わると、盤面を丸ごと作り直す。
      // 「もう一度」でも、エンジン・打鍵の記録・ミスの跡が前の回から持ち越されないようにするため
      key={`${matchCount}-${state.attempt}`}
      topics={matchTopics}
      // ヘッダーの右に出す「VS 成長する CPU 58 WPM」。選んだ相手の名前と、実際に走る速さ
      rivalName={choice === "growing" ? m.speedGrowing : cpuSpeedName(choice, m)}
      onRetry={retry}
      onNext={next}
      onChallengeGrowing={choice === "growing" ? null : challengeGrowing}
      onChangeSpeed={changeSpeed}
      // CPU はスタート画面でしか選べない。成長する CPU の速さも、記録を保存した後（打ち切った後）にしか変わらない
      cpuPace={cpuPace}
      calibrate={needsCalibration(choice, growing ?? { ready: false, remaining: 0 })}
      onFinished={saveFinishedPlay}
      growth={growth}
      // 固定の速さの CPU と競っているときは、成長する CPU の知らせを出さない
      growthNews={choice === "growing" ? growthNews : null}
      storageFailed={storageFailed}
      weakKeys={weakKeys}
      // 打つ言葉の部品（エンジン・CPU の進み方・弱点の印）
      kit={kitFor(language)}
      // 試合の種類（BATTLE RACE ならコンボ攻撃とガードがある）
      mode={mode}
    />
  );
}
