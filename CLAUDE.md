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
- 報告や相談の内容をおぐこうがコピーして別の場所に貼ることが多い。長い報告のあとに /copy を打てば、全文がクリップボードに入る。報告は要点を短く。長くなるものは、/copy で渡せる前提で書く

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

## 作業ログ（追記のみ。消さない）

| 日付 | 対象 | 内容 |
|---|---|---|
| 2026-10-05 | 全体 | 雛形、型定義、ローマ字テーブル、日本語エンジン（基本の五十音と濁音）を作った |
| 2026-10-05 | 設定 | @types/node を 20 から 24 に上げた。Vitest 5 が要求するため（Node 本体は 24 なので合わせた） |
| 2026-10-10 | 日本語エンジン | 「ん」「っ」、拗音、小書き文字、長音、句読点に対応。エンジンを、解釈を複数同時に追う方式に作り直した |
| 2026-10-13 | 開発基盤 | .gitignore（.env 系、*.bak など）と commit-msg フック（10文字未満を拒否）を入れた。ステップ5をPCに反映し、テスト313件通過を確認した |
| 2026-10-13 | 引き継ぎ | docs/ を Obsidian の Vault にし、docs/index.md、/start・/handoff、docs/next.md を追加。.gitignore に Obsidian の端末固有ファイルと docs/private/ を追加 |
| 2026-10-14 | 画面・基盤 | 文言の多言語化の土台（messages.ts）、タスク3（タイム・WPM・正確率・ミス数）、キー別ミス集計（上位3つ）、タスク4（5カテゴリ×5個のお題と id、Enter で次へ）を実装。Shift 等の名前付きキーがミスになるバグを直し、押しっぱなし・IME 中も無視するようにした |
| 2026-10-14 | 運用 | Obsidian の共有設定（docs/.obsidian/）を git に入れた。git add -A / git add . を使わないルールを足した。テスト411件通過（画面確認はまだ） |
