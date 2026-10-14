// 打ち切ったときの結果の欄。値の整え方は src/lib/resultView.ts に任せ、ここは並べるだけ。
// 色は使わず、項目名と値の文字で伝える（色だけに頼らない表示）。

import type { Messages } from "@/lib/messages";
import { buildResultRows } from "@/lib/resultView";
import type { SessionStats } from "@/lib/stats";
import styles from "./ResultPanel.module.css";

interface ResultPanelProps {
  readonly stats: SessionStats;
  readonly m: Messages;
}

export function ResultPanel({ stats, m }: ResultPanelProps) {
  const rows = buildResultRows(stats, m);
  return (
    <section className={styles.panel} aria-label={m.resultHeading}>
      <h2 className={styles.heading}>{m.resultHeading}</h2>
      {/* dl（説明リスト）にすると、読み上げでも「項目名と値の組」として伝わる */}
      <dl className={styles.rows}>
        {rows.map((row) => (
          <div key={row.id} className={styles.row}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
