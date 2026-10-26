# Manual check for the hooks. Expected results are in each comment. (ASCII only: PowerShell 5 misreads UTF-8 without BOM)
Set-Location C:\dev\typing-game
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
