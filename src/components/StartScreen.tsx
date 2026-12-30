"use client";

// スタート画面。ロゴ、副題、CPU を選ぶ4枚のカード、説明、開始ボタンを出す（見た目は docs/design/keystriker-v4/README.md）。
// 開始ボタンには最初からフォーカスを当てる。マウスを使わなくても、Enter か Space で始められるようにするため。
// さらに、スタート画面にいる間は、カードなどにフォーカスが移っていても Enter で始められる（src/lib/startKey.ts）。

import { useEffect, useRef, useState } from "react";
import type { CpuChoice } from "@/lib/cpuChoice";
import { CPU_SPEEDS, cpuWpmOf } from "@/lib/cpuSpeed";
import { FIRST_BATTLE } from "@/lib/firstBattle";
import { grownSinceFirst, type GrowingCpu, type GrowthJourney } from "@/lib/growingCpu";
import { cpuSpeedName, type Messages } from "@/lib/messages";
import { shouldStartOnKey } from "@/lib/startKey";
import { browserStorage, hasSeenBattleRules, markBattleRulesSeen } from "@/lib/battleRulesSeen";
import { BattleRulesDialog } from "./BattleRulesDialog";
import { FirstBattleDialog } from "./FirstBattleDialog";
import frameStyles from "./Frame.module.css";
import buttonStyles from "./GameButton.module.css";
import type { GameMode, Language } from "@/types/typing";
import { GameHeader } from "./GameHeader";
import { LanguageToggle } from "./LanguageToggle";
import { SoundToggle } from "./SoundToggle";
import styles from "./StartScreen.module.css";

/** 公開用リポジトリの Issues。送るには GitHub のアカウントが要る */
const FEEDBACK_URL = "https://github.com/kouogu13-star/keystriker-public/issues";

interface StartScreenProps {
  readonly m: Messages;
  readonly onStart: () => void;
  /** はじめてのバトルを始める（種類と相手は firstBattle.ts で決めてある） */
  readonly onStartFirstBattle: () => void;
  /** 初めて遊ぶ人か。記録を読み込み中で、まだ分からなければ null */
  readonly newcomer: boolean | null;
  /** いま選ばれている CPU */
  readonly choice: CpuChoice;
  /** CPU を選び直したときに呼ぶ */
  readonly onChoiceChange: (choice: CpuChoice) => void;
  /** 成長する CPU のいまの強さ。記録を読み込み中なら null */
  readonly growing: GrowingCpu | null;
  /** 成長する CPU が育った道のり。まだ強さが決まっていなければ null */
  readonly journey: GrowthJourney | null;
  /** ブラウザ内の記録を読み込めなかったか。そのときは成長する CPU が作れないので、理由を伝える */
  readonly storageFailed: boolean;
  /** 「記録を見る」ボタン（RECORD 画面を開く） */
  readonly onOpenRecords: () => void;
  /** 最初のフォーカスを「スタート」ではなく「記録を見る」に当てるか（RECORD 画面から戻ったとき） */
  readonly focusRecordsButton: boolean;
  /** 打つ言葉（日本語 / 英語）と、選び直したときに呼ぶ */
  readonly language: Language;
  readonly onLanguageChange: (language: Language) => void;
  /** 試合の種類（通常レース / BATTLE RACE）と、選び直したときに呼ぶ */
  readonly mode: GameMode;
  readonly onModeChange: (mode: GameMode) => void;
}

interface ModeCardProps {
  readonly m: Messages;
  readonly value: GameMode;
  readonly selected: boolean;
  readonly onSelect: () => void;
  readonly en: string;
  readonly name: string;
  readonly note: string;
}

/**
 * 試合の種類を選ぶカード1枚（2026-11-23）。CPU のカードと同じく、中身は本物のラジオボタン（矢印キーで選び直せる）。
 * 縦に場所を取らないよう、英字の札・名前・一言を横に並べた低いカードにする
 */
function ModeCard({ m, value, selected, onSelect, en, name, note }: ModeCardProps) {
  const className = [
    frameStyles.frame,
    styles.card,
    styles.modeCard,
    value === "battle" ? styles.modeCardBattle : undefined,
    selected ? styles.cardSelected : undefined,
  ]
    .filter((part): part is string => part !== undefined)
    .join(" ");
  return (
    <label className={className}>
      <input type="radio" className={styles.radio} name="game-mode" value={value} checked={selected} onChange={onSelect} />
      <span className={styles.cardEn} aria-hidden="true">
        {en}
      </span>
      <span className={styles.modeText}>
        <span className={styles.cardName}>{name}</span>
        <span className={styles.cardNote}>{note}</span>
      </span>
      {selected ? <span className={styles.selectedTag}>{m.selectedTag}</span> : null}
    </label>
  );
}

/** 成長する CPU の選択肢の横に出す文。いまの WPM か、記録が足りなければ最初の3語で合わせること */
function growingDetail(growing: GrowingCpu | null, m: Messages): string {
  if (growing === null) {
    return m.growingLoading;
  }
  return growing.ready ? m.growingNow(String(growing.wpm)) : m.growingCalibrate;
}

interface RivalCardProps {
  readonly m: Messages;
  readonly value: CpuChoice;
  readonly selected: boolean;
  readonly onSelect: () => void;
  readonly name: string;
  readonly detail: string;
  /** 英字の札（SLOW など） */
  readonly en: string;
  /** 一言の説明（「まずは慣れたい人に」など） */
  readonly note: string;
}

/** 速さごとの英字の札と一言の説明（見本のカード）。switch で全部書くので、速さを足して書き忘れると型エラーになる */
function rivalLabels(choice: CpuChoice, m: Messages): { readonly en: string; readonly note: string } {
  switch (choice) {
    case "slow":
      return { en: m.speedSlowEn, note: m.speedSlowNote };
    case "normal":
      return { en: m.speedNormalEn, note: m.speedNormalNote };
    case "fast":
      return { en: m.speedFastEn, note: m.speedFastNote };
    case "growing":
      return { en: m.speedGrowingEn, note: m.speedGrowingNote };
  }
}

/**
 * CPU を選ぶカード1枚。中身は今までどおりのラジオボタン（矢印キーでも選び直せる。ブラウザ標準の動き）。
 * 選んでいるカードは、白い太枠＋紫の内枠＋「選択中」の札で示す（色だけに頼らない）
 */
function RivalCard({ m, value, selected, onSelect, name, detail, en, note }: RivalCardProps) {
  const className = [
    frameStyles.frame,
    styles.card,
    value === "growing" ? styles.cardGrowing : undefined,
    selected ? styles.cardSelected : undefined,
  ]
    .filter((part): part is string => part !== undefined)
    .join(" ");
  return (
    <label className={className}>
      {/* ラジオボタンは見た目からは隠し、カード全体の枠と「選択中」の札で選んでいることを示す。
          中身は本物のラジオボタンのままなので、矢印キーでの選び直しと読み上げはそのまま使える */}
      <input
        type="radio"
        className={styles.radio}
        name="cpu-speed"
        value={value}
        checked={selected}
        onChange={onSelect}
      />
      <span className={styles.cardEn} aria-hidden="true">
        {en}
      </span>
      <span className={styles.cardName}>{name}</span>
      {/* 数字の無い文（最初の3語で合わせる、など）は、見出しの極太の字だと潰れて読めないので、本文の字で出す */}
      <span className={/WPM/u.test(detail) ? styles.cardDetail : `${styles.cardDetail} ${styles.cardDetailText}`}>{detail}</span>
      <span className={styles.cardNote}>{note}</span>
      {selected ? <span className={styles.selectedTag}>{m.selectedTag}</span> : null}
    </label>
  );
}

export function StartScreen({
  m,
  onStart,
  onStartFirstBattle,
  newcomer,
  choice,
  onChoiceChange,
  growing,
  journey,
  storageFailed,
  onOpenRecords,
  focusRecordsButton,
  language,
  onLanguageChange,
  mode,
  onModeChange,
}: StartScreenProps) {
  const startButtonRef = useRef<HTMLButtonElement>(null);
  const recordsButtonRef = useRef<HTMLButtonElement>(null);
  const firstBattleRef = useRef<HTMLButtonElement>(null);
  // 出会ったときより育っていたら、成長する CPU のカードの一言を、どれだけ育ったかに変える
  const grownBy = journey === null ? 0 : grownSinceFirst(journey);
  const grownNote = journey !== null && grownBy > 0 ? { note: m.growthSinceFirstShort(String(journey.firstWpm), String(grownBy)) } : {};
  // 最初のフォーカスをどちらに当てるかは、表示したときの値で決める（後から値が変わっても、フォーカスを動かさない）
  const [initialFocusRecords] = useState(focusRecordsButton);
  // BATTLE RACE のルールの窓を開いているか（BattleRulesDialog）
  const [rulesOpen, setRulesOpen] = useState(false);
  // はじめてのバトルの案内を開いているか（FirstBattleDialog）
  const [introOpen, setIntroOpen] = useState(false);
  // 初めての人が「自分で設定して遊ぶ」を選んだか。記録の画面から戻ったときは、その画面へは設定の側からしか行けないので、選んだ後とみなす
  const [customize, setCustomize] = useState(focusRecordsButton);
  // 初めての人には、設定の代わりにはじめてのバトルの入り口を大きく出す。設定も1回押せば出る
  const showFirstBattle = newcomer === true && !customize;
  const loading = newcomer === null;

  // 試合の種類を選び直したとき。初めて BATTLE RACE を選んだら、ルールの窓を開く（見たかどうかは battleRulesSeen.ts）。
  // 試合の種類は保存しておらず、ページを開くと通常レースから始まるので、BATTLE RACE で遊ぶには必ずここを通る
  function selectMode(next: GameMode): void {
    onModeChange(next);
    if (next === "battle" && !hasSeenBattleRules(browserStorage)) {
      setRulesOpen(true);
    }
  }

  function closeRules(): void {
    setRulesOpen(false);
    markBattleRulesSeen(browserStorage);
  }

  function openCustomize(): void {
    setIntroOpen(false);
    setCustomize(true);
  }

  // 攻撃とガードは案内で見せたので、後で BATTLE RACE を選んだときに、ルールの窓をもう一度自動では開かない
  function startFirstBattle(): void {
    markBattleRulesSeen(browserStorage);
    onStartFirstBattle();
  }

  // autoFocus 属性ではなく、表示した後に focus() を呼ぶ。
  // autoFocus は、読み上げソフトの利用者が状況をつかむ前に移動してしまうと嫌われやすく、lint でも注意されるため
  useEffect(() => {
    // 読み込み中は中身を隠しているので、どの画面を出すか決まってから当てる
    if (loading) {
      return;
    }
    if (showFirstBattle) {
      firstBattleRef.current?.focus();
    } else {
      (initialFocusRecords ? recordsButtonRef : startButtonRef).current?.focus();
    }
  }, [initialFocusRecords, loading, showFirstBattle]);

  // スタート画面にいる間は、どこにフォーカスがあっても Enter で始める（判定は src/lib/startKey.ts）。
  // この画面が消えると外れるので、試合中の Enter には反応しない
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      // 窓を開いている間は始めない（窓の Enter は、窓の中のボタンを押すだけにする）。
      // 読み込み中も、まだどちらの画面か決まっていないので待つ
      if (rulesOpen || introOpen || loading) {
        return;
      }
      const target = event.target instanceof Element ? event.target : null;
      const start = shouldStartOnKey({
        key: event.key,
        repeat: event.repeat,
        isComposing: event.isComposing,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        onButton: target !== null && target.closest("button, a") !== null,
      });
      if (start) {
        event.preventDefault();
        if (showFirstBattle) {
          setIntroOpen(true);
        } else {
          onStart();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onStart, rulesOpen, introOpen, loading, showFirstBattle]);

  const opponent = `${cpuSpeedName(FIRST_BATTLE.choice, m)} ${m.wpmValue(String(cpuWpmOf(FIRST_BATTLE.choice)))}`;
  const languageName = language === "ja" ? m.languageJa : m.languageEn;

  return (
    <div className={styles.screen}>
      <GameHeader m={m}>
        {/* 遊んだ人が感想や不具合を送る場所（1.0 の条件、2026-12-29）。遊んでいる画面を失わないよう、別のタブで開く。
            画面の下に置くと、小さい画面で縦にはみ出したので、高さの増えないヘッダーに置く */}
        <a className={styles.feedbackLink} href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" title={m.feedbackLinkNote}>
          {m.feedbackLink}
        </a>
        <LanguageToggle m={m} language={language} onChange={onLanguageChange} />
        <SoundToggle m={m} />
        <p className={styles.imeBadge}>{m.imeBadge}</p>
      </GameHeader>

      <section className={styles.hero} aria-labelledby="start-heading">
        <p className={styles.eyebrow}>{m.startEyebrow}</p>
        {/* 大きなロゴ。読み上げでは、2つの部分をつなげず「KEY STRIKER」と読ませる */}
        <h1 id="start-heading" className={styles.title} aria-label={`${m.logoKey} ${m.logoStriker}`}>
          <span aria-hidden="true">{m.logoKey}</span>
          <span className={styles.titleAccent} aria-hidden="true">
            {m.logoStriker}
          </span>
        </h1>
        <p className={styles.subtitle}>{m.startSubtitle}</p>
      </section>

      {/*
        指で操作する端末（スマホ・タブレット）だけに出す注意。このゲームは物理キーボードの keydown で打つので、
        画面のキーボードが出ず1文字も打てない。説明が無いと「壊れている」と受け取られる（公開前レビュー 2-1、2026-11-07）。
        出し分けは CSS（hover: none かつ pointer: coarse）だけで行う。JavaScript で判定しないので、最初に配る HTML と食い違わない
      */}
      <p className={styles.touchNotice} role="note">
        {m.startTouchNotice}
      </p>

      {showFirstBattle ? (
        <section className={`${frameStyles.frame} ${styles.firstBattle}`} aria-labelledby="first-battle-heading">
          <p className={styles.eyebrow}>{m.firstBattleLabel}</p>
          <h2 id="first-battle-heading" className={styles.firstBattleHeading}>
            {m.firstBattleHeading}
          </h2>
          <p className={styles.firstBattleSetup}>{m.firstBattleSetup(opponent, languageName)}</p>
          <div className={styles.firstBattleButtons}>
            <button
              type="button"
              ref={firstBattleRef}
              className={`${buttonStyles.button} ${buttonStyles.primary} ${styles.startButton}`}
              onClick={() => setIntroOpen(true)}
            >
              {m.firstBattleButton}
            </button>
            <button type="button" className={buttonStyles.button} onClick={openCustomize}>
              {m.customizeButton}
            </button>
          </div>
          <p className={styles.touchStartNote}>{m.startTouchButtonNote}</p>
        </section>
      ) : null}

      {/* いつもの設定。記録を読み終わるまでは場所だけ取って隠す（初めての人の画面と入れ替わって、ちらつかないように） */}
      {showFirstBattle ? null : (
        <div className={loading ? `${styles.settings} ${styles.settingsLoading}` : styles.settings}>
          {/* 試合の種類（通常レース / BATTLE RACE）。CPU の速さとは別のまとまりにする */}
          <div className={styles.modeSection}>
            {/* はじめてのバトルは、2回目からも小さく残す。見出しの行の右の空きに置くので、高さは増えない */}
            <button type="button" className={`${styles.firstBattleLink} ${styles.startButton}`} onClick={() => setIntroOpen(true)}>
              {m.firstBattleButton}
            </button>
            <fieldset className={styles.rivals}>
              <legend className={styles.rivalLegend}>
                <span className={styles.eyebrow}>{m.modeSelectLabel}</span>
                <span className={styles.rivalTitle}>{m.modeLegend}</span>
              </legend>
              <div className={styles.modeCards}>
                <ModeCard
                  m={m}
                  value="race"
                  selected={mode === "race"}
                  onSelect={() => selectMode("race")}
                  en={m.modeRaceEn}
                  name={m.modeRaceName}
                  note={m.modeRaceNote}
                />
                <ModeCard
                  m={m}
                  value="battle"
                  selected={mode === "battle"}
                  onSelect={() => selectMode("battle")}
                  en={m.modeBattleEn}
                  name={m.modeBattleName}
                  note={m.modeBattleNote}
                />
              </div>
            </fieldset>
          </div>

          {/* fieldset と legend で「CPU の速さをえらぶ」のまとまりだと、読み上げにも伝わる */}
          <fieldset className={styles.rivals}>
            <legend className={styles.rivalLegend}>
              <span className={styles.eyebrow}>{m.rivalSelectLabel}</span>
              <span className={styles.rivalTitle}>{m.speedLegend}</span>
            </legend>
            <div className={styles.cards}>
              {CPU_SPEEDS.map((option) => (
                <RivalCard
                  key={option.id}
                  m={m}
                  value={option.id}
                  selected={option.id === choice}
                  onSelect={() => onChoiceChange(option.id)}
                  name={cpuSpeedName(option.id, m)}
                  detail={m.wpmValue(String(option.wpm))}
                  {...rivalLabels(option.id, m)}
                />
              ))}
              <RivalCard
                m={m}
                value="growing"
                selected={choice === "growing"}
                onSelect={() => onChoiceChange("growing")}
                name={m.speedGrowing}
                detail={growingDetail(growing, m)}
                {...rivalLabels("growing", m)}
                {...grownNote}
              />
            </div>
          </fieldset>

          <div className={styles.footer}>
            <div className={styles.notes}>
              <p>{m.startNoteSync}</p>
              <p>{m.startNoteStorage}</p>
            </div>
            {/*
              指で操作する端末では、スタートをタップしても始まらないようにする（CSS の .startButton）。
              画面のキーボードでは打てないので、始めても CPU だけが進み、「壊れている」と受け取られたため（2026-11-07 スマホ実機）。
              タップ（pointer-events）だけを止めて、ボタン自体は残す。キーボードをつないだタブレットなら、
              最初からフォーカスが当たっているので Enter で始められる
            */}
            <div className={styles.startArea}>
              <div className={styles.startButtons}>
              {/* BATTLE RACE を選んでいる間だけ、ルールの窓を開き直すボタンを出す（一度閉じた後も見直せるように） */}
              {mode === "battle" ? (
                <button type="button" className={buttonStyles.button} onClick={() => setRulesOpen(true)}>
                  {m.battleRulesButton}
                </button>
              ) : null}
              {/* 記録を見るボタン。ボタンの上の Enter は、そのボタンを押す（startKey.ts の onButton）ので、試合は始まらない */}
              <button type="button" ref={recordsButtonRef} className={buttonStyles.button} onClick={onOpenRecords}>
                {m.recordButton}
              </button>
              <button
                type="button"
                ref={startButtonRef}
                className={`${buttonStyles.button} ${buttonStyles.primary} ${styles.startButton}`}
                onClick={onStart}
              >
                {m.startButton}
              </button>
              </div>
              <p className={styles.touchStartNote}>{m.startTouchButtonNote}</p>
            </div>
          </div>
        </div>
      )}

      {storageFailed ? (
        <p className={styles.notice} role="status">
          {m.storageFailed}
        </p>
      ) : null}
      <BattleRulesDialog m={m} open={rulesOpen} onClose={closeRules} />
      <FirstBattleDialog
        m={m}
        open={introOpen}
        opponent={opponent}
        languageName={languageName}
        onStart={startFirstBattle}
        onCustomize={openCustomize}
        onClose={() => setIntroOpen(false)}
      />
    </div>
  );
}
