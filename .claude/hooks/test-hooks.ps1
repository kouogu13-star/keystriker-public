# Manual check for the hooks. Expected results are in each comment. (ASCII only: PowerShell 5 misreads UTF-8 without BOM)
# Why InputEncoding: Windows PowerShell 5.1 pipes text to native programs (node) with the console input encoding.
# When the console is UTF-8 with BOM (code page 65001), node receives EF BB BF before the JSON and JSON.parse fails.
# Claude Code itself sends JSON without a BOM, so only this manual test needs the fix. The old value is restored at the end.
Set-Location C:\dev\typing-game
$prevInputEncoding = [Console]::InputEncoding
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false
try {
  function Try-Guard($cmd) {
    $json = @{ tool_input = @{ command = $cmd } } | ConvertTo-Json -Compress
    $out = $json | node .claude/hooks/guard-git.mjs 2>&1
    "{0,-22} exit={1}  {2}" -f $cmd, $LASTEXITCODE, ($out -join ' ')
  }
  Try-Guard "git add -A"            # expect exit=2
  Try-Guard "git add ."             # expect exit=2
  Try-Guard "git add --all"         # expect exit=2
  Try-Guard "git add src/a.ts"      # expect exit=0
  Try-Guard "git add .gitignore"    # expect exit=0 (dotfile names are fine)
  Try-Guard "git commit -m test"    # expect exit=0 when no .env is staged
  Try-Guard "git push"              # expect exit=0 plus "ask" JSON
  Try-Guard "npm test"              # expect exit=0
  '{"stop_hook_active":false}' | node .claude/hooks/verify-on-stop.mjs
  "stop hook exit=$LASTEXITCODE (expect 0 when no code changes)"
} finally {
  [Console]::InputEncoding = $prevInputEncoding
}
