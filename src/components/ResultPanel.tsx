// 打ち切ったときの結果の欄。値の整え方は src/lib/resultView.ts に任せ、ここは並べるだけ。
// 色は使わず、項目名・値・記号（✕）の文字で伝える（色だけに頼らない表示）。

import type { GrowthChange } from "@/lib/growingCpu";
import { describeKey, type Messages } from "@/lib/messages";
import type { MissKeyCount } from "@/lib/missKeys";
import type { RaceResult } from "@/lib/raceResult";
import { buildGrowthRow, buildRaceSummary, buildResultRows, type ResultRow } from "@/lib/resultView";
import type { SessionStats } from "@/lib/stats";
import styles from "./ResultPanel.module.css";

/** 結果の欄に出すもの一式 */
export interface ResultData {
  readonly stats: SessionStats;
  /** 間違えやすい「押すべきキー」の上位（多い順） */
  readonly topMissKeys: readonly MissKeyCount[];
  /** CPU との勝ち負け */
  readonly race: RaceResult;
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
  const rows = buildResultRows(result.stats, m);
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
    </section>
  );
}
