// BATTLE RACE の詳しいルールの一覧。ルールの窓と、はじめてのバトルの案内の両方で使う

import type { Messages } from "@/lib/messages";
import styles from "./BattleRulesDialog.module.css";

interface BattleRulesListProps {
  readonly m: Messages;
}

export function BattleRulesList({ m }: BattleRulesListProps) {
  const rules = [
    { name: m.battleRulesAttackName, text: m.battleRulesAttack },
    { name: m.battleRulesRushName, text: m.battleRulesRush },
    { name: m.battleRulesGuardName, text: m.battleRulesGuard },
  ];
  return (
    <>
      <dl className={styles.rules}>
        {rules.map((rule) => (
          <div key={rule.name} className={styles.rule}>
            <dt className={styles.ruleName}>{rule.name}</dt>
            <dd className={styles.ruleText}>{rule.text}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.win}>{m.battleRulesWin}</p>
    </>
  );
}
