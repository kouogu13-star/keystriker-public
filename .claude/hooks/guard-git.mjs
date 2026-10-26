// PreToolUse hook（Bash を実行する直前に必ず動くチェック）
// CLAUDE.md の「お願い」だったルールを、ここで確実に守らせる。
//  - git add -A / git add . / git add --all は止める（勝手に入るファイルを防ぐ）
//  - .env 系がステージされた状態の git commit は止める
//  - git push は毎回おぐこうに確認を出す
import { execSync } from "node:child_process";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const input = JSON.parse(raw);
const cmd = String(input?.tool_input?.command ?? "");

// 終了コード2 = ブロック。stderr の文はClaudeに理由として渡る
function block(reason) {
  process.stderr.write(reason);
  process.exit(2);
}

if (/\bgit\s+add\s+(-A\b|--all\b|\.(\s|$|;|&))/.test(cmd)) {
  block("git add -A / git add . は禁止。コミットするファイルを名前で指定して git add してください。");
}

if (/\bgit\s+commit\b/.test(cmd)) {
  let staged = "";
  try {
    staged = execSync("git diff --cached --name-only", { encoding: "utf8" });
  } catch {
    // git が動かない場所ではチェックできないので通す（判定不能を理由に作業を止めない）
    staged = "";
  }
  const secret = staged.split(/\r?\n/).find((f) => /(^|\/)\.env(\.|$)/.test(f));
  if (secret) block(`.env 系のファイル（${secret}）がステージされている。git restore --staged で外してからコミットしてください。`);
}

if (/\bgit\s+push\b/.test(cmd)) {
  // ブロックではなく「確認を出す」。auto モードでもおぐこうの返事を待つ
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "push は取り返しがつかない操作。入るコミットとファイル一覧を確認してから許可してください。",
    },
  }));
}
process.exit(0);
