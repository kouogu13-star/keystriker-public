# 公開前レビュー（2026-11-07、Claude Code）

対象: コミット b4d1e5f（main の先頭）。友だちに URL を渡す直前の状態。
役割: レビュー係。src/ と docs/progress.md は書いていない。書いたのはこのファイルだけ。

## 調べ方

- 実行した: HEAD を git archive で一時フォルダに取り出し、npm ci → NODE_ENV を消して npm run build → next start -p 3200（プロジェクトの .next と tsconfig.json には触れていない。チャット側の dev サーバー 3000 とも別）
- 実行した: Chrome で http://localhost:3200/ を開いた（このポートは初めて開くので localStorage は空 = 初めての人と同じ）。読み込み直し直後からコンソールを記録し、スタート → 1語目「クラウド」を打ち切り → 2語目へ、まで操作
- 実行した: cpuRival.ts の stunIntervals / totalStunMs を、小数のある時刻で 2000 通り呼ぶ一時テスト（プロジェクトの外に置いた。結果は下の 3-1）
- コードを読んだ: layout.tsx、TypingGame.tsx、StartScreen.tsx、SoundToggle.tsx、sound.ts、match.ts、localSessionRepository.ts、b4d1e5f と 8c749ed の差分
- やっていない: スマホ実機・スマホの画面幅での表示（Chrome の窓の大きさを変える操作が効かず、1038px のままだった）。localStorage が使えない状態の実機確認（下はコードを読んだ推測と、既存の単体テスト）。1試合を最後まで打つ確認（チャット側が確認済みとのことなので省いた）

## 1. 初めての人が開いたとき

問題なし（実行して確認）
- 初回（localStorage が空）: スタート画面が出て、成長する CPU は「あと 3 回で解放」。コンソールのメッセージは 0 件（エラー・警告・hydration の食い違いの報告なし）
- スタート → カウントダウン → 打鍵 → 語の切り替え → CPU の進み具合の表示: 動いた。コンソールは 0 件のまま
- build の結果は / と /_not-found が Static（あらかじめ作ったファイルを配るだけ）。サーバー側で落ちる箇所はない
- SSR とブラウザの食い違い: 起きない作りになっている（コードを読んだ）
  - 10語を選ぶ乱数（TypingGame.tsx の seedBase、Math.random）は、試合が始まってから使われる。最初に配る画面（スタート画面）には出ない
  - SOUND ON/OFF は useSyncExternalStore にサーバー用の値（isMutedOnServer）を渡していて、食い違わない
  - 記録の読み込みは画面が出た後（useEffect）

localStorage が使えないとき（コードを読んだ推測 + 既存の単体テスト）
- 記録: LocalSessionRepository が例外を SessionStorageError にし、TypingGame が「保存できない」の注意を出して遊べる。localSessionRepository.test.ts で、読めない・書けない・保存場所に触れない、をテスト済み
- 音の設定: sound.ts が try/catch で「鳴らす」にして続ける

### 1-1. 低 / src/lib/sound.ts 49行目と62行目 / コメントだけの catch

- 何が起きるか: 動きの問題はない。ただ CLAUDE.md の「空の catch も書かない（エラーは握りつぶさず、型のあるエラーで投げる）」に合っていない
- 根拠: コードを読んだ
- 対処案: 公開を止める理由にはならない。後で、catch (error: unknown) で受けて「読めない環境では鳴らす設定にする」ことを型のある形で扱う（あるいは決まりの例外として CLAUDE.md に書く）

## 2. スマホで開かれたとき

### 2-1. 中〜高 / src/components/TypingBoard.tsx 510行目（window の keydown だけで入力を受ける） / スマホでは1文字も打てない

- 何が起きるか: スマホで URL を開くと、スタート画面は出てスタートも押せる。しかし文字を入れる欄が無いので、画面のキーボードが出ない。カウントダウンの後、CPU だけが進み、試合が終わらない。説明も出ないので「壊れている」と受け取られやすい。LINE などで URL を渡すと、まずスマホで開かれることが多い
- 根拠: コードを読んだ（入力欄はスタート画面の速さを選ぶラジオボタンだけ。画面で数えた結果も、ラジオ以外の入力欄は 0 個）。スマホ実機では試していない
- 対処案（最小）: スマホ対応はせず、「PC のキーボードで遊んでね」と伝える
  - スタート画面に、指で操作する端末だけに出る1行を足す。CSS の @media (hover: none) and (pointer: coarse) で出し分ければ、JavaScript も SSR の食い違いも要らない
  - URL を渡すときの文にも「PC で開いてね」と書く（コードを触らずにできる、いちばん安い対処）
  - スマホでも打てるようにする（隠した入力欄を置いて画面のキーボードを出す）は、日本語入力やフリック入力の扱いが重いので、今回は勧めない

## 3. 今日の変更（8c749ed のひるみの合計上限、b4d1e5f の ◇ 表示）

問題なし（コードを読んだ + テスト）
- stunIntervals の上限: 区間を時刻の順に並べて残りから引く形。弱点を打つ時刻は後になるほど大きいので、後から打っても前の区間は変わらない。上限をまたぐ区間の切り詰め、上限 0、省略時の上限なし、もテストにある
- ひるみの音: 合計が増えたときだけ鳴らす判定（下の 3-1 の小数の件を除く）
- 説明の文の入れ替えに aria-live を付けている。入れ替えは1試合に1回だけ

### 3-1. 中 / src/components/TypingBoard.tsx の weakSpent（totalStunMs(stuns) >= WEAK_POINT_STUN_TOTAL_CAP_MS）と src/lib/cpuRival.ts の stunIntervals / 小数の誤差で、使い切りの判定が外れることがある

- 何が起きるか: 止まる区間の長さは (打った時刻 + 200) − 打った時刻 で、打った時刻（event.timeStamp）は 12345.678 のような小数。この引き算は 200 ちょうどにならないことがあり、5回打った合計が 999.9999999999991 になる。すると
  - weakSpent が false のままなので、上限に届いているのに ◆ が ◇ に変わらず、説明も「ミスなしで打つと CPU がひるむ」のまま残る（b4d1e5f で直したかった状態が、一部の試合で戻る）
  - 6回目の弱点で、合計が約 0.0000000000018 ミリ秒だけ増えるので、TypingBoard.tsx の stunned が true になり、止まっていないのにひるみの音が鳴る（8c749ed の「上限後は鳴らさない」が外れる）
- 根拠: 実行した。小数のある時刻で5回離れて打つ組み合わせを 2000 通り作り、本物の stunIntervals / totalStunMs を呼んだ。5回の合計が 1000 未満になったのが 105 通り、そのうち6回目で合計がわずかに増えた（音が鳴る）のが 13 通り。例: total5=999.9999999999991、6回目で +1.8189894035458565e-12
- 対処案（どれか1つ）
  - A（おすすめ）: TypingBoard.tsx で、打った時刻を整数のミリ秒に丸めてから stunStartsRef に入れる（Math.round(hitAtMs)）。区間の長さが整数どうしの引き算になり、200・1000 がちょうどになる。1ミリ秒未満のずれは体感に影響しない
  - B: 判定に余裕を持たせる。weakSpent を totalStunMs(stuns) >= cap − 0.5 にし、stunned も「増えた量が 0.5ミリ秒より大きい」で判定する
  - どちらでも、この 999.9999999999991 になる例をテストに足す（見つけたバグはテストとして残す、の決まり）

### 3-2. 低 / 結果の WEAK HIT / 回数と、実際に効いたひるみが食い違う

- 何が起きるか: 上限に届いた後も WEAK HIT は数え続けるので、「WEAK HIT 14回」でも効いたのは 1.0秒分（約5回）。遊んだ人は「14回ひるませた」と受け取りやすい
- 根拠: コードを読んだ + progress.md の自動試遊の結果（WEAK HIT 14回・16回、ひるみは +1.0秒）
- 対処案: 結果の行を「WEAK HIT 14回（ひるみ 1.0 秒）」のように、効いた時間も並べる。公開を止める理由にはならない

## 4. 公開に向けて足りないもの

### 4-1. 中 / src/app/layout.tsx の metadata / 共有したときの表示（Open Graph）が無い

- 何が起きるか: LINE・Discord・X などに URL を貼ったとき、タイトルと説明だけ、または何も出ない。ゲームの見た目が伝わらない
- 根拠: 実行した（next start の HTML の head に og: のタグが無い。あるのは title「KEY STRIKER」、description「あなたと同じ速さで強くなるライバル」、viewport、favicon だけ）
- 対処案: metadata に openGraph（title・description・locale: "ja_JP"・type: "website"）を足し、src/app/opengraph-image.png（1200×630、スタート画面のスクショで十分）を置く。Next.js はこのファイル名を自動で og:image にする。公開した URL が決まったら metadataBase も入れる（og:image の URL を正しく組み立てるため）

### 4-2. 低 / src/app/favicon.ico と public/ / 雛形のまま

- 何が起きるか: タブのアイコンが create-next-app の雛形のまま（2026-10-05 の雛形のコミットから変わっていない）。public/ に使っていない雛形の画像（file.svg、globe.svg、next.svg、vercel.svg、window.svg）が残っていて、公開先からも取れる
- 根拠: git log と ls で確かめた。画面で使っているかは grep していない（雛形のまま残っているだけの見込み）
- 対処案: ロゴの「/」か「K」の1文字アイコンに差し替える。public/ の雛形の画像は、使っていないことを grep で確かめてから消す（消すのはおぐこうの確認の後）

### 4-3. 低 / 検索に出したくない場合 / 友だち限定のつもりなら noindex

- 何が起きるか: 今は検索エンジンに載ってもよい作り（robots の指定なし）。URL が広まると検索に出ることがある
- 根拠: コードを読んだ（metadata に robots の指定なし、robots.txt なし）
- 対処案: 友だち限定のうちは metadata に robots: { index: false } を入れる。広く公開すると決めたら外す

## まとめ（公開を止めるべきもの）

- 公開を止めるほどの壊れ方は見つからなかった。初めて開く人の画面はエラーなく動いた
- 公開前にやっておくとよい順
  1. スマホの人への一言（2-1）。少なくとも URL を渡す文に「PC で開いてね」
  2. 使い切りの判定の小数の誤差（3-1）。小さな修正とテスト1件
  3. 共有したときの表示（4-1）
- 後でよいもの: 3-2、4-2、4-3、1-1

## 追記: 69ba37c の確認（2026-11-07、Claude Code）

対象: 69ba37c（2-1・3-1・4-1・4-2 への対応）。src/ と docs/progress.md は書いていない。

### 調べ方

- 実行した: 前回の一時コピーを 69ba37c に入れ替え（package.json・package-lock.json は b4d1e5f から変わっていないので、入れたライブラリはそのまま使った）、NODE_ENV を消して npm run build → next start -p 3200。プロジェクトの .next と tsconfig.json には触れていない
- 実行した: プロジェクトで npm test（650件通過）・npm run typecheck・npm run lint（どちらも通過）
- 実行した: 前回の 2000 通りの再現テストを、69ba37c の stunIntervals / totalStunMs に向けてもう一度
- 実行した: Chrome で http://localhost:3200/ を開き、ページの中に幅 320・360・390・720・1000・1280px の iframe を作って、スタート画面のロゴの位置と横のはみ出しを測った（窓の大きさを変える操作は前回効かなかったため）
- 実行した: curl で head の og: / twitter: のタグと、/icon.svg・/opengraph-image.png・/favicon.ico の応答を見た
- コードを読んだ: 69ba37c の差分、node_modules/next の metadataBase を決める処理（resolve-url.js・resolve-opengraph.js）
- やっていない: 指で操作する端末（スマホ・タブレット・タッチ画面付きノート PC）での実機確認。下の 2 の端末ごとの出方は、CSS の決まりから読んだ推測
- 一時コピーは確認の後に消した

### 1. 3-1 の直し方（mergeStuns で時刻を整数に丸めた）

問題なし（実行して確認）
- 前回の再現テスト 2000 通り: 5回の合計が 1000 未満になったのは 0 通り、6回目で合計が増えたのも 0 通り（前回は 105 通り・13 通り）
- コミットにも、2000 通りで「5回でちょうど 1000、6回目で増えない」を確かめるテストが入っている（見つけたバグをテストとして残す、の決まりに合う）
- 丸めは「並び順を変えない」形（Math.round は大きい時刻ほど大きいか同じ値になる）なので、「後から打っても前の区間は変わらない」約束は保たれる
- CPU の位置とタイムのずれは、止まり始めが最大 0.5ミリ秒前後にずれるだけ。画面の更新や遊ぶ人には分からない

#### 1-a. 低 / src/lib/cpuRival.ts の mergeStuns と src/components/TypingBoard.tsx / 丸めで、ゴールの直後に止まり始める区間ができることがある

- 何が起きるか: TypingBoard は「打った瞬間（hitAtMs）に CPU がまだゴールしていなければ止める」と判定してから区間を足す。区間の始まりは四捨五入で最大 0.5ミリ秒後ろにずれるので、CPU がその 0.5ミリ秒の間にゴールすると、区間はゴールの後から始まる。CPU のタイムは変わらない（ゴール後の区間は足さない作り）が、合計は増えるので、ひるみの音が鳴り、上限も 0.2秒分減る
- 根拠: コードを読んだ推測。起きるには、CPU のゴールと弱点の打鍵が 0.5ミリ秒以内に重なる必要があり、実際にはほぼ起きない
- 対処案: 直さなくてよい。気になるなら、判定に使う時刻も Math.round(hitAtMs) にそろえる

#### 1-b. 低 / src/lib/cpuRival.test.ts / 小数の時刻での CPU の位置とタイムのテストが無い

- 何が起きるか: 足されたテストは合計（totalStunMs）だけを見ている。小数の時刻で打ったときの cpuKanaAt・cpuFinishMs が、丸めた区間どおりに動くことは、テストで確かめていない
- 根拠: コードを読んだ（前からある位置・タイムのテストは、どれも整数の時刻）
- 対処案: 公開を止める理由にはならない。後で「1234.6 に打つ → 止まるのは 1235〜1435」のように、位置とタイムを1件ずつ確かめるテストを足す

### 2. スマホ向けの注意（StartScreen の touchNotice）

問題なし（PC は実行して確認、指の端末はコードからの推測）
- PC（マウス）: matchMedia('(hover: none) and (pointer: coarse)') は false、注意の display は none で出ない（実行して確認）
- 出し分けは CSS だけなので、最初に配る HTML とブラウザの表示が食い違わない。display: none のときは読み上げにも出ない
- スマホ（iPhone・Android）: いちばん主な入力が指なので、hover: none かつ pointer: coarse になり、出る（推測。実機では未確認）
- タッチ画面付きのノート PC: hover と pointer は「いちばん主な入力」で決まる。タッチパッドかマウスがあれば、主な入力はそちらなので出ない（推測。any-pointer: coarse は使っていないので、タッチ画面があるだけでは出ない）

#### 2-a. 低 / src/lib/messages.ts の startTouchNotice / キーボードを付けたタブレットでは、文が事実と合わない

- 何が起きるか: iPad に物理キーボードだけを付けた場合や、Windows のタブレットモード（キーボードを外した Surface など）では、主な入力が指のままなので注意が出る。物理キーボードがあれば keydown は届くので実際には打てるが、文は「タブレットでは文字を打てない」と言い切っている
- 根拠: CSS の決まりから読んだ推測。実機では未確認
- 対処案: 文を「スマホやタブレットだけでは文字を打てないよ。PC か、キーボードをつないだ端末で開いてね」のように、キーボードがあれば遊べることが分かる言い方にする。表示の条件は今のままでよい

### 3. スタート画面のロゴの文字の下限（56px → 32px）

問題なし（実行して確認）
- iframe の幅ごとの、ロゴの文字の大きさと左右の端（iframe の中の座標）。縦のスクロールバーの分（約18px）だけ中身の幅は狭い。どの幅でも横のはみ出しは無かった

| 幅 | 文字の大きさ | ロゴの左端〜右端 | 横のはみ出し |
|---|---|---|---|
| 320px | 32px（下限） | 7〜295 | なし |
| 360px | 32.8px | 23〜319 | なし |
| 390px | 35.6px | 26〜347 | なし |
| 720px | 65.9px | 54〜648 | なし |
| 1000px | 91.7px | 78〜904 | なし |
| 1280px | 117.5px | 109〜1168 | なし |

- 下限に当たるのは 348px より狭いときだけ（9.2vw が 32px を下回る幅）。広い幅の見た目は前と同じ

### 4. layout.tsx の openGraph と、icon.svg・opengraph-image.png の置き方

問題なし（実行して確認）
- head に og:title・og:description・og:site_name・og:locale（ja_JP）・og:type（website）・og:image（幅 1200・高さ 630・image/png）と、twitter:card（summary_large_image）・twitter:title・twitter:description・twitter:image が出た
- opengraph-image.png は 1200×630 の PNG（約 413KB）。/opengraph-image.png は 200 で返る
- icon.svg は link rel="icon"（type="image/svg+xml"、sizes="any"）として出て、/icon.svg は 200 で返る。中身は 64×64 の SVG（背景・紫の「/」・水色の「K」）で、外部の読み込みは無い
- metadataBase を書いていない件: ローカルの build では「localhost:3000 を使う」と警告が出て、og:image も http://localhost:3000/… になった。ただ、node_modules/next の resolve-url.js を読むと、Vercel では本番が VERCEL_PROJECT_PRODUCTION_URL、プレビューが VERCEL_BRANCH_URL か VERCEL_URL を使う。layout.tsx のコメント（Vercel では公開した URL を自動で使う）は正しい。Vercel のシステム環境変数を切っていない限り、手当ては要らない

#### 4-a. 低 / src/app（favicon.ico を消した） / /favicon.ico が 404 になる

- 何が起きるか: link rel="icon" を読まずに /favicon.ico を直接取りに行くもの（一部の古いブラウザや、ブックマーク・リンクの表示に使う仕組み）では、アイコンが出ない。今のブラウザのタブは icon.svg を使うので問題ない
- 根拠: 実行した（/favicon.ico は 404）
- 対処案: 公開を止める理由にはならない。気になるなら、icon.svg から 32×32 の favicon.ico を作って src/app に戻す（Next.js は両方あれば両方を出す）。スマホのホーム画面に追加されたとき用の apple-icon.png（180×180）も、同じく後回しでよい

#### 4-b. 低 / public/ / 4-2 の雛形の画像は残ったまま

- 何が起きるか: 69ba37c ではタブのアイコンは差し替わったが、public/ の雛形の画像（file.svg、globe.svg、next.svg、vercel.svg、window.svg）は残っている。公開先から取れるが、画面には出ない
- 根拠: 実行した（git ls-files public）
- 対処案: 前回と同じ。使っていないことを grep で確かめてから、おぐこうの確認の後に消す

### まとめ

- 69ba37c は、前回の 2-1・3-1・4-1 をちゃんと直している。3-1 の再現は 0 通りになった。公開を止める問題は見つからなかった
- 残りは全部「低」: 1-a（ほぼ起きない）、1-b（テストの抜け）、2-a（キーボード付きタブレットでの文）、4-a（favicon.ico の 404）、4-b（public/ の雛形）。どれも公開の後でよい
