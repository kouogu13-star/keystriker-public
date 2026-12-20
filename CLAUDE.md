@AGENTS.md

# タイピング練習ゲーム

Web で動く、日本語・英語対応のタイピング練習ゲーム。個人開発（ポートフォリオ用）。
現在地は docs/progress.md。始めるときは、まずそれを読む。

## 作業ルール

- 決めるのはおぐこう。AIは選択肢とメリット・デメリットを出し、勝手に方針を決めない。やむを得ず仮置きしたことは、docs/progress.md の「AIが仮置きした方針」に書く
- 初心者が理解できるように、専門用語は（）で補足する。コードには「なぜそう書くか」をコメントで残す
- any は使わない。空の catch も書かない（エラーは握りつぶさず、型のあるエラーで投げる）
- ファイル名は半角英数字のみ。Markdown では太字の記号 ** を使わない
- 判定ロジック（src/engines/）は、画面に依存させない。変更したら、必ず単体テストを足す
- 完了と報告する前に、npm test / npm run typecheck / npm run lint が通ることを確認する
- git のユーザー設定は、このリポジトリのローカル設定（kouogu13-star）を使う。グローバル設定は大学用なので触らない
- git add -A や git add . は使わない。コミットするファイルは名前を指定して入れる（勝手に入るファイルを防ぐため）
- 上の「git add -A 禁止」「完了前の test / typecheck / lint」と、push 前の確認は .claude/settings.json の hook（.claude/hooks/）でも強制している。hook に止められたら、回避せずに理由に従って直す
- 報告や相談の内容をおぐこうがコピーして別の場所に貼ることが多い。長い報告のあとに /copy を打てば、全文がクリップボードに入る。報告は要点を短く。長くなるものは、/copy で渡せる前提で書く

## 言葉（2026-11-16 おぐこう確定）

- 返事・報告・表・途中経過は、すべて日本語で書く（コマンドやコードはそのまま）

## 確認なしで進めてよいこと（2026-11-13 おぐこう確定）

開発を速くするため、確認で止まる回数を減らす。ただし本番（keystriker.vercel.app）は main への push で自動公開されるので、そこだけは止まる。

- 確認なしで進める: コードの変更、テスト・ビルド・画面確認、作業ブランチでのコミット、作業ブランチの push（Vercel がブランチごとにプレビュー用の URL を作る。本番は変わらない）
- 消すときはごみ箱に入れる: ファイルやフォルダを消すときは、ごみ箱に入れる。worktree を片付けるときは、フォルダをごみ箱に入れてから git worktree prune する。ブランチは、main に入った後なら消してよい
- 止まって OK をもらう（1日1回まとめてでよい）: main に入れる・main を push する。送るコミットとファイルの一覧を見せる。.env 系が入っていないことを確かめる
- しない: 履歴の書き換え（reset・rebase・amend）、強制 push
- push したら、何を送ったかを毎回報告する
- 上の「作業ルール」と下の「Amlhere と Comet Gravity から引き継いだルール」にある push・削除の確認は、この節の決まりに置き換える

## チャット側の Claude との分担（2026-11-07 おぐこう確定）

Claude のチャットと Claude Code で、進捗を共有しながら進めている。伝言の読み違い・同時の書き換え・環境の変化の伝え漏れが実際に起きたので、次を守る。

1. 引き継ぎはファイルで行う
   - 確認の結果や決めたことは、チャット側が docs/progress.md に直接書くか、次の形で貼る:「確認した人: チャット側 / 日時: … / 結果: … / 対象: …」
   - 誰が・いつ・何を、が書かれていない伝言は、確認済みとして扱わない。progress.md に「確認済み」と書く前に、それが分からなければ聞く
2. 同時に書くのは片方だけ
   - 片方が実装している間、もう片方は src/ と docs/progress.md を書かない（読むのはよい）
   - 交代する前に、書いた側がコミットして、git status が空であることを確かめる
   - 着手するときは git status と git log を見て、相手の変更が残っていないか確かめる。残っていたら、自分のコミットに混ぜず、どうするかを聞く
3. 環境を変えたら、最初に伝える
   - フォルダの移動、dev サーバーの起動、設定ファイルの変更をしたら、次に貼る文の頭に書く
   - dev サーバーや build を動かすと、Next.js が tsconfig.json を自動で書き換える（整形と .next/dev/dev/types の1行）。コミットに混ぜず、git restore tsconfig.json で戻す

## 作業場所の決まり（2026-11-30 おぐこう確定）

C:\dev\typing-game は、おぐこうが VS Code でコードを見るための場所。

- C:\dev\typing-game は常に main のままにする。ここでブランチを切り替えたり、作業ブランチを開いたままにしない
- 作業は git worktree で別フォルダ（C:\dev\ks-〇〇）を作ってやる。C:\dev\ks-english はチャット側の作業場所なので触らない
- main に新しいコミットが入ったら、typing-game でも git pull して最新にしておく。未コミットの変更があるときは pull せず、おぐこうに報告する

## Amlhere と Comet Gravity から引き継いだルール

1. 始める前に
   - git init、.gitignore（.env / .env.* / *.bak を最初から）、設計理由を docs/ の1か所に記録、引き継ぎの入口（このファイルと docs/progress.md）を最初に作る。全部済み（2026-10-13）
2. 作業中
   - コミットメッセージは意味のある文にする（Claude Code か Claude が書く）。Source Control パネルから1文字メッセージでコミットしない
   - .git/hooks/commit-msg が10文字未満を弾く。フックは git 管理外なので、新しい環境では scripts/git-hooks/commit-msg をコピーして入れ直す
   - 見つけたバグはテストとして残す
   - 「直った」と1回の確認で言わない。テスト件数など数字を取ってから言う
3. push の前
   - 入るファイルの一覧を見せる。.env 系が入っていないことを確認する
4. 取り返しのつかない操作（ファイル削除、チャット削除、push）
   - auto モードでも、一覧を見せて、おぐこうの返事をもらってから実行する
5. LLM 機能
   - キーをチャットに貼らない。レート制限とコスト上限を先に決める。AIの出力が空・壊れている場合に備え、受け取る側で検証する
6. 時間配分
   - 機能を盛りすぎない。Phase ごとに「ここで十分」を先に決める

## Obsidian 連携

- docs/ フォルダを Obsidian の Vault として開く（Obsidian で docs/ を「フォルダを Vault として開く」）。.obsidian/ の設定は端末固有の分だけ .gitignore で除外済み
- 引き継ぎは docs/next.md（3行）と docs/progress.md。始めるときは /start、終わるときは /handoff（定義は .claude/commands/）
- docs/private/ は AI にも git にも渡さない置き場
- Obsidian 連携（docs/ の整理、.obsidian/ 設定、/start /handoff の仕組み）は承認なしで進めてよい。終わったら何をしたか報告する。お金がかかるもの（Obsidian Sync など）は別

## 設計の方針

- 入力判定は言語ごとのエンジン（InputEngine）に分ける。今は日本語エンジンだけ。英語は後から足す
- 日本語エンジンは、「いま有効な解釈」を複数同時に持つ方式。「ん」（n か nn か）と「っ」（kka か xtu か）は、次のキーが来るまで決まらないため
- 打鍵ログ（KeystrokeLog）は言語共通の形にする。苦手キー分析などは、この形だけを見る
- 保存は SessionRepository という窓口を挟む。最初はブラウザ内、後でDBに差し替える
- 文言は最初から多言語化（i18n）に乗せる
- LLM のAPIキーは、サーバー側（Route Handler）にだけ置く。ブラウザ側に出さない

## ファイル構成（日本語エンジン）

| ファイル | 役割 |
|---|---|
| src/types/typing.ts | 言語共通の型（KeystrokeLog、InputEngine など） |
| src/engines/japanese/romajiTable.ts | かな → ローマ字の候補（データ）。拗音などの2文字の組も |
| src/engines/japanese/units.ts | 読みを「打つ単位」に分ける。「ん」の打ち方もここで決める |
| src/engines/japanese/japaneseEngine.ts | 1キーずつの判定。解釈を複数同時に追う |
| src/engines/japanese/errors.ts | エンジンが投げるエラーの型 |

## コマンド

| 目的 | コマンド |
|---|---|
| 開発サーバー | npm run dev |
| テスト | npm test |
| 型チェック | npm run typecheck |
| lint | npm run lint |
| ビルド | npm run build |

## 置き場所について

このフォルダは OneDrive の外（C:\dev）に置いている。Next.js は node_modules に数万ファイルを作るので、OneDrive 内だと同期が重くなり、.git も壊れやすいため。

- 2026-10-26 に本体が OneDrive の中（デスクトップ\自分のポートフォリオ一覧\自分が作ったゲーム\タイピングゲーム\typing-game）に移っていた。10-28 に C:\dev へ戻したと記録されているが、11-07 には再び OneDrive の中にあり、C:\dev\typing-game は無かった（いつ移ったかは分からない）。2026-11-07 に、コピーで C:\dev\typing-game へ戻した（おぐこう確定）
- 置き場所を変えるときは、先におぐこうに確かめ、このファイル・docs/progress.md・目印フォルダの README.md と start-typing.cmd を合わせて直す

## 作業ログ

docs/worklog.md に追記する（追記のみ。消さない）。
