"use client";

// RECORD 画面（記録の推移、2026-11-16）。スタート画面の「記録を見る」から開き、「戻る」か Esc でスタート画面に戻る。
// 上に4つの数（遊んだ試合・遊んだ日・連続・最高 WPM）、真ん中に打つ速さ / 正確率のグラフ、
// 下に「最近10試合とその前の10試合」の比べと、苦手キーの変化を出す。計算は src/lib/progress.ts。

import { useEffect, useMemo, useRef, useState } from "react";
import { describeKey, type Messages } from "@/lib/messages";
import {
  PROGRESS_CHART_COUNT,
  PROGRESS_WINDOW,
  movingAverage,
  progressPoints,
  progressSummary,
  weakKeyTrends,
  type WeakKeyTrend,
} from "@/lib/progress";
import { rankOf, winLossOf } from "@/lib/matchRecord";
import { formatOneDecimal } from "@/lib/stats";
import { weakKeysFrom } from "@/lib/weakKeys";
import type { SessionRecord } from "@/types/typing";
import frameStyles from "./Frame.module.css";
import buttonStyles from "./GameButton.module.css";
import { GameHeader } from "./GameHeader";
import { RecordChart } from "./RecordChart";
import { SoundToggle } from "./SoundToggle";
import styles from "./RecordScreen.module.css";

interface RecordScreenProps {
  readonly m: Messages;
  /** 保存した記録（古い順）。null は読み込み中 */
  readonly records: readonly SessionRecord[] | null;
  readonly onBack: () => void;
  /** ブラウザ内の記録を読み書きできなかったか。そのときは「記録がまだ無い」ではなく、保存できない理由を出す */
  readonly storageFailed: boolean;
}

type ChartMetric = "wpm" | "accuracy";

/** 正確率（0〜1）を「96.5」のような百分率の文字にする */
function percent(value: number | null): string {
  return formatOneDecimal(value === null ? null : value * 100, "—");
}

/** 差を「+12.3」「−4.0」の文字にする。0 は「±0.0」 */
function signed(value: number): string {
  const text = formatOneDecimal(Math.abs(value), "—");
  if (text === "0.0") {
    return `±${text}`;
  }
  return value > 0 ? `+${text}` : `−${text}`;
}

/** 苦手キーが減ったか増えたか。差が 1 ポイント未満なら「変わらない」 */
function trendLabel(trend: WeakKeyTrend, m: Messages): string {
  if (trend.recentRate === null || trend.previousRate === null) {
    return m.recordWeakNoPrevious;
  }
  const diff = trend.recentRate - trend.previousRate;
  if (Math.abs(diff) < 0.01) {
    return m.recordWeakSame;
  }
  return diff < 0 ? m.recordWeakBetter : m.recordWeakWorse;
}

export function RecordScreen({ m, records, onBack, storageFailed }: RecordScreenProps) {
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const [metric, setMetric] = useState<ChartMetric>("wpm");
  // いまの時刻は、画面を開いたときに1回だけ決める（描き直しのたびに「連続」の数が変わらないように）
  const [now] = useState(() => Date.now());

  // 開いたら「戻る」にフォーカスを当てる。キーボードだけでもすぐ戻れるように
  useEffect(() => {
    backButtonRef.current?.focus();
  }, []);

  // Esc でも戻る
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape" && !event.isComposing) {
        event.preventDefault();
        onBack();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onBack]);

  const loaded = useMemo(() => records ?? [], [records]);
  const summary = useMemo(() => progressSummary(loaded, now), [loaded, now]);
  const winLoss = useMemo(() => winLossOf(loaded), [loaded]);
  const rank = useMemo(() => rankOf(loaded), [loaded]);
  const chartPoints = useMemo(() => progressPoints(loaded).slice(-PROGRESS_CHART_COUNT), [loaded]);
  const trends = useMemo(() => weakKeyTrends(loaded, weakKeysFrom(loaded).map((weak) => weak.key)), [loaded]);

  const values = chartPoints.map((point) =>
    metric === "wpm" ? point.wpm : point.accuracy === null ? null : point.accuracy * 100,
  );
  const averages = movingAverage(values, PROGRESS_WINDOW);
  const unit = (value: number | null): string =>
    metric === "wpm" ? formatOneDecimal(value, "—") : `${formatOneDecimal(value, "—")}%`;
  const firstValue = values.find((value) => value !== null) ?? null;
  const lastValue = [...values].reverse().find((value) => value !== null) ?? null;
  const needMore = PROGRESS_WINDOW + 1 - summary.totalMatches;

  return (
    <div className={styles.page}>
      {/* ヘッダーは、スタート画面・盤面と同じく幅いっぱいに置く（中身だけを 1280px に収める） */}
      <GameHeader m={m}>
        <SoundToggle m={m} />
      </GameHeader>
      <div className={styles.screen}>

        <div className={styles.top}>
          <div>
            <p className={styles.eyebrow}>{m.recordEyebrow}</p>
            <h1 className={styles.title}>{m.recordTitle}</h1>
          </div>
          <button type="button" ref={backButtonRef} className={buttonStyles.button} onClick={onBack}>
            {m.recordBack}
          </button>
        </div>

        {/*
          読み込み中（records が null）は一文だけ出す。数の画面を出すと「0試合・0日」が一瞬見えてしまうため。
          記録が無いときは、保存できない環境（シークレットウィンドウの設定など）ならその理由を、
          そうでなければ「まだ記録がない」を出す（Claude Code のレビュー 9ca3b41 の「中」）
        */}
        {records === null || loaded.length === 0 ? (
          <p className={`${frameStyles.frame} ${styles.empty}`} role="status">
            {records === null ? m.recordLoading : storageFailed ? m.storageFailed : m.recordEmpty}
          </p>
        ) : (
          <>
            <dl className={styles.stats}>
              <div className={styles.stat}>
                <dt className={styles.statLabel}>{m.recordMatchesLabel}</dt>
                <dd className={styles.statValue}>{summary.totalMatches}</dd>
                {/* 勝敗は 2026-12-29 から残している。それより前の試合は分からないので、合計が試合数に届かないことがある */}
                {winLoss === null ? null : (
                  <dd className={styles.statSub}>
                    {m.recordWinLoss(String(winLoss.wins), String(winLoss.losses), String(winLoss.draws))}
                  </dd>
                )}
              </div>
              <div className={styles.stat}>
                <dt className={styles.statLabel}>{m.recordDaysLabel}</dt>
                <dd className={styles.statValue}>{m.recordDaysValue(String(summary.daysPlayed))}</dd>
              </div>
              <div className={styles.stat}>
                <dt className={styles.statLabel}>{m.recordStreakLabel}</dt>
                <dd className={styles.statValue}>{m.recordDaysValue(String(summary.streakDays))}</dd>
              </div>
              <div className={styles.stat}>
                <dt className={styles.statLabel}>{m.recordBestLabel}</dt>
                <dd className={styles.statValue}>{formatOneDecimal(summary.bestWpm, "—")}</dd>
                {rank === null ? null : <dd className={styles.statSub}>{`${m.rankLabel} ${m.rankName(String(rank))}`}</dd>}
              </div>
            </dl>

            <section className={`${frameStyles.frame} ${styles.panel}`} aria-labelledby="record-chart-heading">
              <div className={styles.panelTop}>
                <h2 id="record-chart-heading" className={styles.panelHeading}>
                  {m.recordChartTitle}
                </h2>
                {/* 切り替えは、押しているボタンを aria-pressed と太い枠で示す（色だけに頼らない） */}
                <div className={styles.toggle}>
                  <button
                    type="button"
                    className={styles.toggleButton}
                    aria-pressed={metric === "wpm"}
                    onClick={() => setMetric("wpm")}
                  >
                    {m.recordChartWpm}
                  </button>
                  <button
                    type="button"
                    className={styles.toggleButton}
                    aria-pressed={metric === "accuracy"}
                    onClick={() => setMetric("accuracy")}
                  >
                    {m.recordChartAccuracy}
                  </button>
                </div>
              </div>
              <RecordChart
                values={values}
                averages={averages}
                step={metric === "wpm" ? 20 : 5}
                fixedMax={metric === "wpm" ? undefined : 100}
                formatTick={(tick) => (metric === "wpm" ? String(tick) : `${tick}%`)}
                label={[m.recordChartCount(String(values.length)), m.recordChartFirst(unit(firstValue)), m.recordChartLast(unit(lastValue))].join("。")}
              />
              <p className={styles.legend} aria-hidden="true">
                <span className={styles.legendEach}>{m.recordChartEach}</span>
                <span className={styles.legendAverage}>{m.recordChartAverage}</span>
              </p>
            </section>

            <div className={styles.bottom}>
              <section className={`${frameStyles.frame} ${styles.panel}`} aria-labelledby="record-compare-heading">
                <h2 id="record-compare-heading" className={styles.panelHeading}>
                  {m.recordCompareTitle}
                </h2>
                {summary.previousWpm === null || summary.recentWpm === null ? (
                  <p className={styles.note}>{m.recordCompareNeedMore(String(Math.max(1, needMore)))}</p>
                ) : (
                  <dl className={styles.compare}>
                    <div className={styles.compareRow}>
                      <dt>{m.recordChartWpm}</dt>
                      <dd>
                        {formatOneDecimal(summary.previousWpm, "—")} → {formatOneDecimal(summary.recentWpm, "—")}
                        <strong className={styles.delta}>{signed(summary.recentWpm - summary.previousWpm)}</strong>
                      </dd>
                    </div>
                    <div className={styles.compareRow}>
                      <dt>{m.recordChartAccuracy}</dt>
                      <dd>
                        {percent(summary.previousAccuracy)}% → {percent(summary.recentAccuracy)}%
                        {summary.previousAccuracy !== null && summary.recentAccuracy !== null ? (
                          <strong className={styles.delta}>
                            {signed((summary.recentAccuracy - summary.previousAccuracy) * 100)}
                          </strong>
                        ) : null}
                      </dd>
                    </div>
                  </dl>
                )}
              </section>

              <section className={`${frameStyles.frame} ${styles.panel}`} aria-labelledby="record-weak-heading">
                <h2 id="record-weak-heading" className={styles.panelHeading}>
                  {m.recordWeakTitle}
                </h2>
                {trends.length === 0 ? (
                  <p className={styles.note}>{m.recordWeakNone}</p>
                ) : (
                  <ul className={styles.weakList}>
                    {trends.map((trend) => (
                      <li key={trend.key} className={styles.weakItem}>
                        {/* 英語ではスペースも苦手キーになる。そのまま出すと空のキーに見えるので、盤面・結果と同じく「スペース」と書く */}
                        <kbd className={styles.weakKey}>{describeKey(trend.key, m).toUpperCase()}</kbd>
                        {/* 苦手キーの数え方では、1か所で何回もミスするとミス率が 1 を超える（weakKeys.ts）。表示は 100% で止める */}
                        <span>
                          {m.recordMissRate(percent(trend.recentRate === null ? null : Math.min(1, trend.recentRate)))}
                        </span>
                        <span className={styles.weakTrend}>{trendLabel(trend, m)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
