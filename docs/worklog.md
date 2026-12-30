# 作業ログ（追記のみ。消さない）

CLAUDE.md から移した（2026-10-21）。毎回読み込まれる CLAUDE.md を軽くするため。

| 日付 | 対象 | 内容 |
|---|---|---|
| 2026-10-05 | 全体 | 雛形、型定義、ローマ字テーブル、日本語エンジン（基本の五十音と濁音）を作った |
| 2026-10-05 | 設定 | @types/node を 20 から 24 に上げた。Vitest 5 が要求するため（Node 本体は 24 なので合わせた） |
| 2026-10-10 | 日本語エンジン | 「ん」「っ」、拗音、小書き文字、長音、句読点に対応。エンジンを、解釈を複数同時に追う方式に作り直した |
| 2026-10-13 | 開発基盤 | .gitignore（.env 系、*.bak など）と commit-msg フック（10文字未満を拒否）を入れた。ステップ5をPCに反映し、テスト313件通過を確認した |
| 2026-10-13 | 引き継ぎ | docs/ を Obsidian の Vault にし、docs/index.md、/start・/handoff、docs/next.md を追加。.gitignore に Obsidian の端末固有ファイルと docs/private/ を追加 |
| 2026-10-14 | 画面・基盤 | 文言の多言語化の土台（messages.ts）、タスク3（タイム・WPM・正確率・ミス数）、キー別ミス集計（上位3つ）、タスク4（5カテゴリ×5個のお題と id、Enter で次へ）を実装。Shift 等の名前付きキーがミスになるバグを直し、押しっぱなし・IME 中も無視するようにした |
| 2026-10-14 | 運用 | Obsidian の共有設定（docs/.obsidian/）を git に入れた。git add -A / git add . を使わないルールを足した。テスト411件通過（画面確認はまだ） |
| 2026-10-17 | 企画 | コンセプトの核を「CPUライバルと競走」に変更（旧: 自分の過去と競うゴースト）。Phase 1.5 を固定の速さの CPU との競走に決めた |
| 2026-10-18 | Phase 1.5 | カウントダウン、CPU のカーソル、勝ち負けと差、速さ3段階と「速さを変える」を実装。「スタート！」の長さがぶれるバグを、タイマーで変わる時刻に起こす形にして直した |
| 2026-10-19 | Phase 1.5 | 画面確認（おぐこう、ほぼ全部OK）。結果の行の高さをそろえ、CPU に反応時間（仮 0.4秒）を持たせた。Phase 1.5 完了 |
| 2026-10-23 | Phase 2 成長する CPU | 記録を localStorage に保存し、最近5回の反応時間と打つ速さの中央値で走る「成長する CPU」を実装（タスク1〜5）。CPU の動き方を「反応時間に1キー目、その後は一定の速さ」に統一。結果の WPM を打つ速さにそろえた。テスト568件通過 |
| 2026-10-25 | 企画 | ゲームの名前を KEY STRIKER（キーストライカー）に決めた。リポジトリ名・URL は keystriker |
| 2026-10-26 | Phase 2 成長する CPU | 画面確認（チャット側の Claude、全項目問題なし）。hook による運用ルールの強制と作業ログの移動をコミットした |
| 2026-10-26 | C2 苦手キーが敵の弱点 | 記録を版2にし、苦手キー（最近20回）を出して弱点の ◆ を付け、ミスなしで打つと CPU が 0.2秒ひるむ仕組みを実装（タスク1〜5） |
| 2026-10-28 | 運用・見た目 | フォルダを C:\dev\typing-game に戻し、GitHub の非公開リポジトリ kouogu13-star/keystriker に push。見た目の仕様（ダーク×ネオン、docs/design/keystriker-v4）を決めた |
| 2026-10-30 | 見た目 | ダーク×ネオンの見た目をスタート・盤面・結果に入れた（Claude Code、タスク1〜4） |
| 2026-11-01 | 1試合と効果音 | 見た目の画面確認（チャット側の Claude）。1試合を連続した10語にし、レースの進み具合と効果音（Web Audio）を足した（チャット側の Claude が実装）。テスト642件通過 |
| 2026-11-07 | 運用 | 本体が再び OneDrive の中にあったので、コピーで C:\dev\typing-game に戻した。CLAUDE.md にチャット側の Claude との分担（引き継ぎはファイルで、同時に書くのは片方だけ、環境の変化は最初に伝える）を足した |
| 2026-11-16 | 統合 | night/20261111-chat-next1646・fix/weak-mark-alt-romaji・night/20261113-chat-ux・night/20261113-romaji-weak を integrate/20261113 にまとめた（ぶつかり無し）。種の決め方を matchSeed に切り出してテストを直した。夜間の3コミットをレビュー。テスト938件・lint・build・tsc、本番ビルドで1試合を確認 |
| 2026-11-16 | RECORD 画面 | スタート画面から開く記録の推移の画面（試合数・遊んだ日・連続日数・最高 WPM、推移のグラフ、最近10試合とその前の比べ、苦手キーの変化）を足した（9ca3b41、チャット側の Claude）。Claude Code がレビュー |
| 2026-11-18 | 英語のお題 | 英語エンジンと英語のお題25個、日本語 / ENGLISH の切り替え。盤面の日本語専用の部分を言語ごとの部品に分けた（2df8f32、チャット側の Claude）。Claude Code がレビューし、指摘をチャット側が直した（b58b3c4、テスト1003件）。2026-11-22 に main へ入って公開（329f2c6） |
| 2026-11-18〜22 | Shift の押し間違い | 英語で Shift を押し忘れたミスを、結果の画面では間違えやすいキーと別に「SHIFT の押し間違い ◯回」と出し（9d8610a）、苦手キーと RECORD のミス率にも数えないようにした（c3c297d）。本物のエンジンから苦手キーまで通すテストを足した（d826d7e、テスト1014件）。チャット側の Claude が実装、Claude Code が c3c297d をレビュー。2026-11-22 に main へ入って公開（329f2c6） |
| 2026-11-22 | 公開 | RECORD 画面・英語のお題・Shift の押し間違いを main へ入れて公開した（29876f4 → 329f2c6、14コミット、おぐこうの OK）。push・Vercel のデプロイ・本番の動作確認（Claude Code とチャット側が日本語・英語を1試合ずつ、エラー 0件）の3つとも成功。公開後に見つけた目盛りの重なり（低）は、チャット側が feature/chart-ticks（ef649b1）で直した（2026-11-23 に main へ） |
| 2026-11-23 | 目盛りの直し | RECORD のグラフで、速さが高いと縦の目盛りの文字が重なっていたのを、目盛りを6本以内に収めるように直した（ef649b1・fb55bb3、チャット側の Claude）。Claude Code がレビューし、テスト1020件と一時フォルダの画面で確かめた。chore/docs-followups と一緒に main へ（ca42d33） |
| 2026-11-23 | お題の増量 | 日本語・英語とも、各カテゴリ5語から20語にした（各100語。06〜20 は AI が作成、79c717d、チャット側の Claude）。Claude Code が読みと英語の言い方を見て、英語5つを直した（9d5d0a6）。feature/battle-race にあり、main には未反映 |
| 2026-11-23〜25 | BATTLE RACE | 通常レースにコンボ攻撃（0.5秒、◆ と合わせて上限 1.5秒）と、予告つきの加速攻撃（ガードはミス1回まで、失敗で CPU が3秒間 1.3倍）を足したモード（1f0617f・bf53102・9457bd2、チャット側の Claude）。Claude Code が3回レビューし、低の指摘を 9d5d0a6・0e95d98 で直した。「ガクチカ」を「自己PR」に差し替えた。おぐこうの試遊はまだ。feature/battle-race にあり、main には未反映 |
| 2026-12-05 | 引き継ぎ | docs/next.md が 2026-10-16 のまま止まっていて、/start が古い前提で始まったので、next.md と progress.md の「次にやること」を今の状態に書き直した（Claude Code、docs/20261205-next）。Obsidian の Vault を typing-game/docs だけにした |
| 2026-12-11 | 画面の大きさ | 767×735（幅 769 で測定）でスタート画面・BATTLE RACE の試合中・結果の画面がはみ出していたのを、CSS だけで1画面に収めた（Claude Code、feature/quality-1211）。1024×735・1280×800・1366×768 でも収まることを確かめた。テスト1755件・tsc・eslint・ビルドが通った |
| 2026-12-11 | 画面の大きさ | いちばん長い結果の画面（英語の BATTLE RACE・遅い打ち始め・SHIFT の押し間違い・間違えやすいキー3つ）が 769×735 で 3px、1024×735 で 159px、1366×768 で 4px はみ出していたのを、ResultPanel.module.css の境目と段の間で直した（Claude Code、feature/quality-1211b）。テスト1755件・tsc・eslint が通った |
| 2026-12-11 | 不具合探し | レビュー役2体の指摘を確かめ、効果音の準備に失敗すると試合が詰む不具合（中）と、RECORD で苦手キーのスペースが空に見える表示（低）を直した（Claude Code、feature/quality-1211c）。残りの低の指摘6つは progress.md に記録。テスト1757件・tsc・eslint が通った |
| 2026-12-11 | 不具合探しの続き | 新しい版の記録が古い版の保存で消える・裏タブで作られた盤面のカウントダウンが止まらない、を直し、英語の打つ文字の列に lang="en" を付けた（Claude Code、feature/quality-1211d）。テスト1759件・tsc・eslint が通り、裏タブと lang は画面でも確かめた |
| 2026-12-11 | 結果を読み上げに伝える | 打ち切った後にフォーカスが移る「次の試合」の説明（aria-describedby）に、WIN! と勝ち負けの文を結び付けた（Claude Code、feature/quality-1211e）。テスト1759件・tsc・eslint が通り、画面で説明の中身を確かめた。読み上げソフトでの実際の聞こえ方は未確認 |
| 2026-12-13 | 公開前の点検 | 全履歴（189 コミット）に秘密の情報が無いことを件数で確かめた。全コミットの作者メールが個人の Gmail なので、公開の前に扱いを決める必要があると progress.md に記録した。日本語と英語の BATTLE RACE を画面で通し、新しい不具合は無かった（Claude Code、feature/quality-1213） |
| 2026-12-14 | ライセンスと公開用リポジトリ | おぐこうが MIT に決めた。LICENSE を置き、package.json と README に書いた。作者メールを noreply に置き換えた写しを kouogu13-star/keystriker-public に非公開で push し、GitHub 上で Gmail 0 件を確かめた。写しは main の 185 コミットで、中身と日時は元と同じ。Claude Code、feature/license-mit |
| 2026-12-14 | 公開してよいファイル | CLAUDE.md・.claude/・docs/ も含めて、リポジトリをそのまま公開してよいとおぐこうが決めた。公開用の写しから外すファイルは無い。Claude Code、docs/publish-files |
| 2026-12-14 | 公開用リポジトリを公開 | おぐこうの指示で kouogu13-star/keystriker-public を公開にした。ログインなしで 200 が返ること、匿名で clone した全コミットのメールが noreply だけなことを確かめた。Claude Code、docs/made-public |
| 2026-12-19 | CapsLock の案内 | 別のセッションが作って C:\dev\typing-game に開いたままだった feature/capslock-notice を、おぐこうの指示で C:\dev\ks-capslock に移して続けた。typing-game は main に戻した。英語のときに CapsLock がオンなら状態の文に案内を出す。テストと画面で確かめた |
| 2026-12-20 | BATTLE RACE のルールの窓 | 初めて BATTLE RACE を選んだときにルールを窓で出す変更を、チャット側が feature/battle-rules で作った。Claude Code がレビューし、窓の文の直しと、CPU が止まることを試合中と同じくひるむと書く直しをした。Claude Code、fix/battle-rules-wording と fix/battle-rules-notes |
| 2026-12-20 | BATTLE RACE の結果の攻撃の時間 | チャット側が feature/battle-result-time で作った変更を Claude Code がレビューした。攻撃で上限を使い切った後の ◆ のせいで、稼いだ時間が少なく出るずれを直し、テストを2つ足した。Claude Code、fix/battle-time-cap |
| 2026-12-20 | ブランチの片付けと hook の直し | main に入ったブランチを手元と origin から消した。おぐこうの指示で feat/progress-view も消した。night/20261111 の hook の直しを main に入れて push し、keystriker-public にも写した。Claude Code、docs/handoff-1220 |
| 2026-12-20 | 消したブランチの確認 | origin から消した26本が main に入っていたかを確かめた。中身ごと失われたものは無く、main に無い作業は承知の上で消した feat/progress-view だけ。Claude Code、docs/handoff-1220b |
| 2026-12-20 | テストの時間切れの記録 | PCが重いときに、重いテストが5秒の時間切れで落ちることを書いた。コードは変えていない。Claude Code、docs/handoff-1220c |
| 2026-12-21 | 重いテストの時間の上限 | 時間切れで落ちる重いテストの上限を30秒に延ばした。中身は変えていない。Claude Code、fix/test-timeouts |
| 2026-12-21 | 引き継ぎ | 本番 7bacdb4 と、テストの時間の上限の直しが main と keystriker-public に入ったことを書いた。Claude Code、docs/handoff-1221 |
| 2026-12-21 | 締めの順番の決まり | 引き継ぎと main への push と公開側への写しの重複を減らす決まりを、CLAUDE.md と handoff の手順に足した。Claude Code |
| 2026-12-29 | 勝敗と段位、最初の試合の競り合い | 勝敗の保存、段位、最初の3語で CPU の速さを合わせる変更が main に入った。レビューの指摘5件も直した。実装はチャット側、レビューは Claude Code、feature/win-and-growth |
| 2026-12-29 | 公開側への写し | main を keystriker-public に写した。消えていたメールの置き換え表は、公開側の履歴から作り直した。Claude Code |
| 2026-12-29 | 苦手キーの練習と有利不利 | 苦手キーの語を増やし、ひるみを打数でそろえ、CPU を表示どおりの打数にし、日本語のお題を300個にした。チャット側、feature/fair-and-practice |
| 2026-12-29 | 音 | 同着に専用の音を付け、ミスなしが続くほど打鍵音を高くした。チャット側、feature/sound-feedback |
| 2026-12-29 | お題に短い文を混ぜる | 名詞ばかりだったお題に短い文を100個足し、1試合に3つ混ぜた。同じ語を避ける範囲を10試合に広げた。チャット側、feature/phrases |
| 2026-12-29 | CPU の成長を見えるようにする | 育った回の札、出会ったときからの伸び、次に育つ条件、試合の始まりの知らせを足した。チャット側、feature/visible-growth |
| 2026-12-29 | 感想を送るリンク | スタート画面に、公開用リポジトリの Issues へのリンクを置いた。チャット側、feature/feedback-link |
| 2026-12-29 | 文章を短くする | README を書き直し、画面の文のかっこを外した。チャット側、fix/plain-words |
| 2026-12-30 | はじめてのバトル | 初めての人向けの入り口と直前の案内、結果に攻撃とガードの効き目の説明を足した。Claude Code、feature/first-battle |
