// 打ち切ったときの結果の欄。値の整え方は src/lib/resultView.ts に任せ、ここは並べるだけ。
// 色は使わず、項目名・値・記号（✕）の文字で伝える（色だけに頼らない表示）。

import type { GrowthChange } from "@/lib/growingCpu";
import { describeKey, type Messages } from "@/lib/messages";
import type { MissKeyCount } from "@/lib/missKeys";
import type { RaceResult } from "@/lib/raceResult";
import {
  buildGrowthRow,
  buildRaceSummary,
  buildResultRows,
  buildWeakHitsRow,
  type ResultRow,
} from "@/lib/resultView";
import type { SessionStats } from "@/lib/stats";
import styles from "./ResultPanel.module.css";

/** 結果の欄に出すもの一式 */
export interface ResultData {
  readonly stats: SessionStats;
  /** 間違えやすい「押すべきキー」の上位（多い順） */
  readonly topMissKeys: readonly MissKeyCount[];
  /** CPU との勝ち負け */
  readonly race: RaceResult;
  /**
   * C2 の弱点。この盤面に弱点の印が出ていたときだけ入れる（印が無ければ null で、結果にも出さない）。
   * hits は弱点ヒットの回数、keys はこの盤面で弱点にした苦手キー（上位3つ）
   */
  readonly weak: { readonly hits: number; readonly keys: readonly string[] } | null;
}

interface ResultPanelProps {
  readonly result: ResultData;
  readonly m: Messages;
  /** この回で成長する CPU がどう変わったか。記録を保存し終えるまでは null */
  readonly growth: GrowthChange | null;
  /** ブラウザ内に記録を保存できなかったか */
  readonly storageFailed: boolean;
}

/** 項目名と値の組を並べる。dl（説明リスト）にすると、読み上げでも「項目名と値の組」として伝わる */
function Rows({ rows }: { readonly rows: readonly ResultRow[] }) {
  return (
    <dl className={styles.rows}>
      {rows.map((row) => (
        <div key={row.id} className={styles.row}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ResultPanel({ result, m, growth, storageFailed }: ResultPanelProps) {
  const baseRows = buildResultRows(result.stats, m);
  const rows = result.weak === null ? baseRows : [...baseRows, buildWeakHitsRow(result.weak.hits, m)];
  const race = buildRaceSummary(result.race, m);
  // 成長する CPU の行は、記録を保存できてから足す（保存できないときは、代わりに下の注意を出す）
  const raceRows = growth === null || storageFailed ? race.rows : [...race.rows, buildGrowthRow(growth, m)];
  return (
    <section className={styles.panel} aria-label={m.resultHeading}>
      <h2 className={styles.heading}>{m.raceHeading}</h2>
      {/* 勝ち負けは、色ではなく文で伝える */}
      <p className={styles.raceMessage}>{race.message}</p>
      <Rows rows={raceRows} />
      {storageFailed ? (
        // 保存できなくても遊ぶのは続けられる。色ではなく文で伝える
        <p className={styles.notice} role="status">
          {m.storageFailed}
        </p>
      ) : null}

      <h3 className={styles.subheading}>{m.resultHeading}</h3>
      <Rows rows={rows} />

      <h3 className={styles.subheading}>{m.resultMissKeysHeading}</h3>
      {result.topMissKeys.length === 0 ? (
        <p>{m.noMissKeys}</p>
      ) : (
        // 順位に意味があるので、ol（番号つきリスト）にする
        <ol className={styles.missKeys}>
          {result.topMissKeys.map((item) => (
            <li key={item.key} className={styles.missKey}>
              <kbd>{describeKey(item.key, m)}</kbd>
              {/* ✕ は見た目の目印。読み上げでは「◯ 回」の文で伝わる */}
              <span aria-hidden="true">✕</span>
              <span>{m.times(String(item.count))}</span>
            </li>
          ))}
        </ol>
      )}

      {result.weak !== null && result.weak.keys.length > 0 ? (
        <>
          <h3 className={styles.subheading}>{m.resultWeakKeysHeading}</h3>
          {/* ミス率の高い順なので、順位として ol にする。◆ は弱点の印と同じ形（読み上げない） */}
          <ol className={styles.missKeys}>
            {result.weak.keys.map((key) => (
              <li key={key} className={styles.missKey}>
                <span aria-hidden="true">◆</span>
                <kbd>{describeKey(key, m)}</kbd>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </section>
  );
}
