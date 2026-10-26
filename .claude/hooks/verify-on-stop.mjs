// Stop hook（Claude が作業を終えようとした時に必ず動くチェック）
// コードに未コミットの変更があるのに test / typecheck / lint が通っていなければ、終わらせずに直させる。
// 同じ変更で一度通ったら記録して、毎ターン走らせ直さない（遅くなるのを防ぐ）。
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const input = JSON.parse(raw);
// 前回この hook が止めた直後なら通す（無限ループ防止）
if (input?.stop_hook_active) process.exit(0);

const sh = (c) => execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

// コードに関係する変更だけを見る（docs/ の編集だけならテストは不要）
const changed = sh("git status --porcelain").split(/\r?\n/)
  .filter((l) => /\s"?(src\/|scripts\/|package\.json|tsconfig|eslint|vitest)/.test(l));
if (changed.length === 0) process.exit(0);

const stamp = createHash("sha1").update(sh("git diff") + changed.join("\n")).digest("hex");
const cacheFile = ".claude/hooks/.last-verified";
if (existsSync(cacheFile) && readFileSync(cacheFile, "utf8") === stamp) process.exit(0);

for (const step of ["npm test", "npm run typecheck", "npm run lint"]) {
  try {
    sh(step);
  } catch (e) {
    const out = `${e.stdout ?? ""}${e.stderr ?? ""}`.split(/\r?\n/).slice(-40).join("\n");
    // 終了コード2 = 終了をブロック。理由はClaudeに渡り、Claudeは作業を続ける
    process.stderr.write(`「${step}」が失敗している。完了と報告する前に直してください。\n${out}`);
    process.exit(2);
  }
}
writeFileSync(cacheFile, stamp);
process.exit(0);
