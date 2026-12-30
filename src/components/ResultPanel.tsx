// 打ち切ったときの結果の画面（docs/design/keystriker-v4/README.md の「結果」）。
// 値の整え方は src/lib/resultView.ts に任せ、ここは並べるだけ。
// 勝ち負けは色ではなく文で伝える。ミスは ✕、弱点は ◆ の記号も添える（色だけに頼らない表示）。

import type { ReactNode } from "react";
import type { BattleSummary } from "@/lib/battleRace";
import type { GrowthChange } from "@/lib/growingCpu";
import { describeKey, type Messages } from "@/lib/messages";
import type { MissKeyCount } from "@/lib/missKeys";
import type { RaceResult } from "@/lib/raceResult";
import {
  buildBattleReasons,
  buildBattleRows,
  buildGrowthRow,
  buildGrowthSkipNote,
  buildJourneyNotes,
  hasGrown,
  buildRaceSummary,
  buildRankRow,
  buildResultRows,
  buildWeakHitsRow,
  splitNumbers,
  type ResultRow,
} from "@/lib/resultView";
import type { SessionStats } from "@/lib/stats";
import frameStyles from "./Frame.module.css";
import styles from "./ResultPanel.module.css";

/** 結果の欄に出すもの一式 */
export interface ResultData {
  readonly stats: SessionStats;
  /** 間違えやすい「押すべきキー」の上位（多い順） */
  readonly topMissKeys: readonly MissKeyCount[];
  /** Shift の押し間違いの回数（英語の大文字。間違えやすいキーには数えない。missKeys.ts） */
  readonly shiftMisses: number;
  /** CPU との勝ち負け */
  readonly race: RaceResult;
  /**
   * C2 の弱点。この盤面に弱点の印が出ていたときだけ入れる（印が無ければ null で、結果にも出さない）。
   * hits は弱点ヒットの回数、stunMs は実際に CPU が止まった時間の合計、keys はこの盤面で弱点にした苦手キー（上位3つ）
   */
  readonly weak: { readonly hits: number; readonly stunMs: number; readonly keys: readonly string[] } | null;
  /** BATTLE RACE のまとめ（コンボ攻撃の回数・ガードの結果・CPU が止まった合計）。通常レースでは null */
  readonly battle: BattleSummary | null;
}

interface ResultPanelProps {
  readonly result: ResultData;
  readonly m: Messages;
  /** この回で成長する CPU がどう変わったか。記録を保存し終えるまでは null */
  readonly growth: GrowthChange | null;
  /** ブラウザ内に記録を保存できなかったか */
  readonly storageFailed: boolean;
  /** 右下に置くボタン（もう一度・設定に戻る・次の試合）。フォーカスの扱いは盤面が持つ */
  readonly actions: ReactNode;
  /**
   * 大きな WIN! と勝ち負けの文に付ける id の頭。盤面が、フォーカスを移すボタンの aria-describedby に使う
   * （`${headlineId}-word` と `${headlineId}-message`）
   */
  readonly headlineId: string;
}

/** 横一列の5つの数字の、英字の項目名（README）。行の id から引く */
function statLabel(id: ResultRow["id"], m: Messages): string {
  switch (id) {
    case "time":
      return m.labelTime;
    case "reaction":
      return m.labelReaction;
    case "wpm":
      return m.labelWpm;
    case "accuracy":
      return m.labelAccuracy;
    case "miss":
      return m.labelMiss;
    default:
      return "";
  }
}

/** 項目名と値の組を並べる。dl（説明リスト）にすると、読み上げでも「項目名と値の組」として伝わる */
interface RowsProps {
  readonly rows: readonly ResultRow[];
  /** 目立たせる行。色だけに頼らないよう、札（highlightTag）も付ける */
  readonly highlightId: ResultRow["id"] | null;
  readonly highlightTag: string;
}

function Rows({ rows, highlightId, highlightTag }: RowsProps) {
  return (
    <dl className={styles.rows}>
      {rows.map((row) => (
        <div key={row.id} className={row.id === highlightId ? `${styles.row} ${styles.rowGrown}` : styles.row}>
          <dt>
            {row.label}
            {row.id === highlightId ? <span className={styles.grownTag}>{highlightTag}</span> : null}
          </dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * 大きな数の欄の文字。数は見出しの字のまま、単位（秒・回・% など）は本文の字で小さく出す。
 * 見出しの字だと「回」が ■ のように潰れて見えたため（2026-11-29）。読み上げでは、つながった1つの文として読まれる
 */
function Figure({ text }: { readonly text: string }) {
  return (
    <>
      {splitNumbers(text).map((part, index) =>
        part.numeric ? (
          part.text
        ) : (
          <span key={index} className={styles.unit}>
            {part.text}
          </span>
        ),
      )}
    </>
  );
}

export function ResultPanel({ result, m, growth, storageFailed, actions, headlineId }: ResultPanelProps) {
  const statRows = buildResultRows(result.stats, m);
  const race = buildRaceSummary(result.race, m);
  const bigWord =
    result.race.outcome === "win"
      ? m.resultWinBig
      : result.race.outcome === "draw"
        ? m.resultDrawBig
        : m.resultLoseBig;
  const playerRow = race.rows.find((row) => row.id === "player");
  const cpuRow = race.rows.find((row) => row.id === "cpu");
  // 差と、成長する CPU の変わり方。成長する CPU の行は、記録を保存できてから足す（保存できないときは、代わりに下の注意を出す）
  const gapRows = race.rows.filter((row) => row.id === "gap");
  const rankRow = growth === null ? null : buildRankRow(growth, m);
  const panelRows = growth === null || storageFailed ? gapRows : [...gapRows, ...(rankRow === null ? [] : [rankRow]), buildGrowthRow(growth, m)];
  // この回を成長する CPU に数えなかったときだけ、勝負の欄の下に理由を一文で出す
  const growthSkipNote = buildGrowthSkipNote(growth, storageFailed, m);
  const grown = growth !== null && !storageFailed && hasGrown(growth);
  const journey = growth === null || storageFailed ? null : buildJourneyNotes(growth.journey ?? null, m);
  const weakHitsRow = result.weak === null ? null : buildWeakHitsRow(result.weak.hits, result.weak.stunMs, m);
  const battleRows = result.battle === null ? null : buildBattleRows(result.battle, m);

  return (
    <section className={styles.screen} aria-label={m.resultHeading}>
      <div className={styles.top}>
        {/* 左: RESULT、大きな WIN!（負けや同着は今の文言を大きく出す）、勝ち負けの文 */}
        <div className={styles.headline}>
          <p className={styles.eyebrow}>{m.labelResult}</p>
          {/* 大きく出すのは短い言葉だけ（WIN! / DRAW / LOSE）。勝ち負けの文は、どの結果でも下に小さく出す。
              長い文を大きな文字で出すと、何行にも折り返して重たく見えたため（2026-11-01 の画面確認） */}
          <h2 id={`${headlineId}-word`} className={styles.bigWin}>
            {bigWord}
          </h2>
          <p id={`${headlineId}-message`} className={styles.message}>
            {race.message}
          </p>
          {/* 攻撃とガードが勝負にどう効いたか。BATTLE RACE だけ（下の BATTLE の欄は数字、ここは理由の文） */}
          {result.battle === null ? null : (
            <ul id={`${headlineId}-reasons`} className={styles.reasons}>
              {buildBattleReasons(result.battle, m).map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
        </div>

        {/* 右のパネル: あなた / VS / CPU のタイム、差、成長する CPU の変わり方 */}
        <div className={`${frameStyles.frame} ${styles.racePanel}`}>
          <h3 className={styles.panelHeading}>{m.raceHeading}</h3>
          <dl className={styles.versus}>
            {playerRow === undefined ? null : (
              <div className={styles.side}>
                <dt>{playerRow.label}</dt>
                <dd className={styles.sideTime}><Figure text={playerRow.value} /></dd>
              </div>
            )}
            {/* VS は見た目の区切り。読み上げでは、2つの組で伝わる */}
            <span className={styles.vs} aria-hidden="true">
              {m.labelVs}
            </span>
            {cpuRow === undefined ? null : (
              <div className={`${styles.side} ${styles.sideCpu}`}>
                <dt>{cpuRow.label}</dt>
                <dd className={styles.sideTime}><Figure text={cpuRow.value} /></dd>
              </div>
            )}
          </dl>
          <Rows rows={panelRows} highlightId={grown ? "growth" : null} highlightTag={m.growthTag} />
          {/* 出会ったときからどれだけ育ったかと、次に何をすれば育つか（2026-12-29。1試合の +1 だけでは、成長しているか分かりづらかった） */}
          {journey === null ? null : (
            <>
              {journey.soFar === null ? null : <p className={styles.growthNote}>{journey.soFar}</p>}
              <p className={styles.nextGrowth}>{journey.next}</p>
            </>
          )}
          {growthSkipNote === null ? null : <p className={styles.growthNote}>{growthSkipNote}</p>}
          {storageFailed ? (
            // 保存できなくても遊ぶのは続けられる。色ではなく文で伝える
            <p className={styles.notice} role="status">
              {m.storageFailed}
            </p>
          ) : null}
        </div>
      </div>

      {/* 横一列の5つ: TIME / REACTION / WPM（打つ速さ）/ ACCURACY / MISS */}
      <h3 className={styles.visuallyHidden}>{m.resultHeading}</h3>
      <dl className={styles.stats}>
        {statRows.map((row) => (
          <div key={row.id} className={styles.stat}>
            <dt className={styles.statLabel}>
              {statLabel(row.id, m)}
              {row.id === "wpm" ? <span className={styles.statNote}>{m.labelWpmNote}</span> : null}
            </dt>
            <dd className={styles.statValue}><Figure text={row.value} /></dd>
          </div>
        ))}
      </dl>

      {/* 下: 左に WEAK HIT・いまの苦手キー・間違えやすいキー、右にボタン3つ */}
      <div className={styles.bottom}>
        <div className={styles.extras}>
          {/* BATTLE RACE だけ: コンボ攻撃の回数とガードの結果を、WEAK HIT と同じ形で並べる。
              攻撃で稼いだ時間と加速で取られた時間は、一文ずつ添える（縦に場所を取らないため）。数の色で得か損かを示し、符号（+ と −）でも伝える */}
          {battleRows === null ? null : (
            <div className={styles.extra}>
              {battleRows.map((row) =>
                row.id === "attackGain" || row.id === "rushLoss" ? (
                  <p key={row.id} className={styles.extraHeading}>
                    {row.label}{" "}
                    {/* 0 のときは符号が付かない（resultView.ts の signedSeconds）。そのときは得も損もしていないので、色を付けない */}
                    <span
                      className={
                        !/[+−]/u.test(row.value)
                          ? styles.timeZero
                          : row.id === "attackGain"
                            ? styles.timeGained
                            : styles.timeLost
                      }
                    >
                      {row.value}
                    </span>
                  </p>
                ) : (
                  <p key={row.id} className={styles.extraLabel}>
                    {row.label}
                    {/* ガードの結果（成功・失敗）は日本語の文なので、太い見出しの字ではなく本文の字で出す */}
                    {row.id === "guard" ? (
                      <span className={styles.guardValue}>{row.value}</span>
                    ) : (
                      <span className={styles.weakHitValue}>
                        <Figure text={row.value} />
                      </span>
                    )}
                  </p>
                ),
              )}
            </div>
          )}
          {weakHitsRow === null || result.weak === null ? null : (
            <div className={styles.extra}>
              <p className={styles.extraLabel}>
                {m.labelWeakHit}
                <span className={styles.weakHitValue}><Figure text={weakHitsRow.value} /></span>
              </p>
              {result.weak.keys.length > 0 ? (
                <>
                  <h3 className={styles.extraHeading}>{m.resultWeakKeysHeading}</h3>
                  {/* ミス率の高い順なので、順位として ol にする。◆ は弱点の印と同じ形（読み上げない） */}
                  <ol className={styles.keys}>
                    {result.weak.keys.map((key) => (
                      <li key={key} className={styles.keyItem}>
                        <span className={styles.weakMark} aria-hidden="true">
                          ◆
                        </span>
                        <kbd>{describeKey(key, m)}</kbd>
                      </li>
                    ))}
                  </ol>
                </>
              ) : null}
            </div>
          )}
          <div className={styles.extra}>
            <h3 className={styles.extraHeading}>{m.resultMissKeysHeading}</h3>
            {result.topMissKeys.length === 0 && result.shiftMisses === 0 ? (
              <p className={styles.noMiss}>{m.noMissKeys}</p>
            ) : result.topMissKeys.length === 0 ? null : (
              // 順位に意味があるので、ol（番号つきリスト）にする
              <ol className={styles.keys}>
                {result.topMissKeys.map((item) => (
                  <li key={item.key} className={styles.keyItem}>
                    <kbd>{describeKey(item.key, m)}</kbd>
                    {/* ✕ は見た目の目印。読み上げでは「◯ 回」の文で伝わる */}
                    <span className={styles.missMark} aria-hidden="true">
                      ✕
                    </span>
                    <span>{m.times(String(item.count))}</span>
                  </li>
                ))}
              </ol>
            )}
            {/* Shift の押し間違いは、キーが苦手なのではないので、間違えやすいキーとは別の行に出す */}
            {result.shiftMisses > 0 ? (
              <p className={styles.keyItem}>
                <kbd>{m.shiftKeyName}</kbd>
                <span>{m.shiftMissLabel}</span>
                <span className={styles.missMark} aria-hidden="true">
                  ✕
                </span>
                <span>{m.times(String(result.shiftMisses))}</span>
              </p>
            ) : null}
          </div>
        </div>
        <div className={styles.actions}>{actions}</div>
      </div>
    </section>
  );
}
