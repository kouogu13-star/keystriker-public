// 画面の文言（メッセージ）の辞書。多言語化（i18n）の土台。
// ライブラリは使わず、型で「全部の言語に、全部の文言がそろっている」ことを保証する。
// - 文言を足すときは、まず Messages に1行足す。すると、訳が無い言語の辞書が型エラーになる
// - 画面側は getMessages() で辞書を受け取り、m.done のように引く。キーを書き間違えると型エラーになる

import type { CpuSpeedId } from "./cpuSpeed";
import type { TopicCategory } from "./topics";

/** 画面の表示言語。いまは日本語だけ。英語を足すときは "en" をここに足し、下の dictionaries にも足す */
export type Locale = "ja";

/** 文言の一覧。値が入るもの（キー名など）は、引数を取る関数にする */
export interface Messages {
  /** 盤面の見出し（読み上げ用の名前） */
  readonly boardLabel: string;
  /** お題が使えないとき。detail はエンジンのエラーの説明 */
  readonly topicUnusable: (detail: string) => string;
  /** 盤面の準備に失敗したとき */
  readonly setupFailed: string;
  /** 次に押すキーの見出し */
  readonly nextKeyLabel: string;
  /** 次に押すキーが無いとき（打ち切った後） */
  readonly nextKeyNone: string;
  /** いまのかなを打ちかけのとき。typed は打った途中のローマ字 */
  readonly typingInProgress: (typed: string) => string;
  /** スペースキーの呼び名 */
  readonly spaceKey: string;
  /** 打ち切ったとき */
  readonly done: string;
  /** カウントダウン中（まだ打てない） */
  readonly countdownWait: string;
  /** カウントダウンが 0 になったとき（「スタート！」） */
  readonly countdownGo: string;
  /** CPU のカーソルに添える名前 */
  readonly cpuLabel: string;
  /** CPU がお題を打ち切ったとき */
  readonly cpuFinished: string;
  /** CPU との勝負の見出し */
  readonly raceHeading: string;
  /** 勝負の行の項目名（自分のタイム・CPU のタイム・差） */
  readonly racePlayerLabel: string;
  readonly raceCpuLabel: string;
  readonly raceGapLabel: string;
  /** 勝負の欄の、成長する CPU の行の項目名 */
  readonly raceGrowthLabel: string;
  /** 成長する CPU の速さの変わり方。value は「+2」「−1」「±0」 */
  readonly growthChange: (value: string) => string;
  /** この回で、成長する CPU が初めて作れたとき。value は WPM の数 */
  readonly growthStarted: (value: string) => string;
  readonly growthTag: string;
  readonly growthSinceFirst: (first: string, diff: string) => string;
  readonly growthSinceFirstShort: (first: string, diff: string) => string;
  readonly growthNext: (matches: string, wpm: string) => string;
  readonly growthNews: (from: string, to: string) => string;
  readonly growthNewsStarted: (value: string) => string;
  /** CPU が止まっている間、CPU のカーソルに添える文字 */
  readonly cpuStunnedLabel: string;
  /** CPU が止まったことを伝える文（読み上げにも伝わる） */
  readonly cpuStunnedStatus: string;
  /** 結果の「弱点ヒット」の行の項目名（弱点のかなをミスなしで打ち終えた回数） */
  readonly resultWeakHitsLabel: string;
  /** 結果の、苦手キー（上位3つ）の見出し */
  readonly resultWeakKeysHeading: string;
  /** 弱点の印（◆）の説明。value は苦手キーを「・」でつないだもの */
  readonly weakLegend: (value: string) => string;
  /** ひるみの合計が上限に届いた後の説明。印は ◇ に変わり、打っても CPU はひるまない */
  readonly weakSpentLegend: string;
  /** 結果の弱点ヒットの回数の後ろに付ける、実際に CPU が止まった時間。value は「1.0」のような秒 */
  readonly weakHitStun: (value: string) => string;
  /** 盤面の英字のラベル（README）。お題の札、相手、次のキー、ミスの数、弱点ヒットの数 */
  readonly labelTarget: string;
  readonly labelVs: string;
  readonly labelNextKey: string;
  readonly labelMiss: string;
  readonly labelWeakHit: string;
  /** 結果の画面の英字のラベル（README）。RESULT、勝ったときの大きな文字、横一列の5つの数字の項目名 */
  readonly labelResult: string;
  readonly resultWinBig: string;
  readonly labelTime: string;
  readonly labelReaction: string;
  readonly labelWpm: string;
  /** WPM の項目名に添える説明（打つ速さで測っていること） */
  readonly labelWpmNote: string;
  readonly labelAccuracy: string;
  /** お題のカテゴリの名前（盤面の札）。どのカテゴリがどの名前かは、categoryName でまとめて引く */
  readonly categoryIt: string;
  readonly categoryJobHunting: string;
  readonly categorySports: string;
  readonly categoryGames: string;
  readonly categoryEntertainment: string;
  readonly categoryPhrase: string;
  /** ブラウザ内に記録を保存できない・読み込めないとき */
  readonly storageFailed: string;
  /** 勝ったとき。gap は差の秒数（「0.7」など） */
  readonly raceWin: (gap: string) => string;
  /** 同着のとき */
  readonly raceDraw: string;
  /** 負けて、差が2秒未満のとき */
  readonly raceLoseClose: (gap: string) => string;
  /** 負けて、差が2秒以上のとき。打ち切れたことを前向きに伝える */
  readonly raceLoseFar: (gap: string) => string;
  /** 正しいキーを押したとき。key は押したキー */
  readonly keyCorrect: (key: string) => string;
  /** 違うキーを押したとき。key は押したキー。✕ を付けて、色が見えなくてもミスだとわかるようにする */
  readonly keyMiss: (key: string) => string;
  /** ミスの文の後ろに足す、正しいキー（2026-11-29） */
  readonly keyMissExpected: (key: string) => string;
  /** 日本語入力がオンだと反応しない、という注意 */
  readonly imeHint: string;
  /** 日本語入力がオンのままキーを押したときに、状態の文として出す知らせ */
  readonly imeOnWarning: string;
  /** 英語で CapsLock がオンのままキーを押したときに、状態の文として出す知らせ。日本語では出さない */
  readonly capsLockWarning: string;
  /** 結果の見出し */
  readonly resultHeading: string;
  /** 結果の項目名 */
  readonly resultTimeLabel: string;
  readonly resultReactionLabel: string;
  readonly resultWpmLabel: string;
  readonly resultAccuracyLabel: string;
  readonly resultMissLabel: string;
  /** 結果の値。value は表示用に整えた数（小数1桁など） */
  readonly seconds: (value: string) => string;
  readonly percent: (value: string) => string;
  readonly times: (value: string) => string;
  /** 値が出せないとき（0秒で WPM が計算できない、など） */
  readonly notAvailable: string;
  /** キー別ミス集計の見出し */
  readonly resultMissKeysHeading: string;
  /** キー別ミス集計で、ミスが1つも無いとき */
  readonly noMissKeys: string;
  /** いま何問目か。value は「03 / 25」のような形（README の「ROUND 01 / 25」） */
  readonly topicCounter: (value: string) => string;
  /** スタート画面の見出し */
  /** ロゴの2つの部分（KEY は白、STRIKER は水色で出す） */
  readonly logoKey: string;
  readonly logoStriker: string;
  /** スタート画面のヘッダーの右に出す注意 */
  readonly imeBadge: string;
  /** スタート画面の、大きなロゴの上の英字のラベル */
  readonly startEyebrow: string;
  /** スタート画面の副題 */
  readonly startSubtitle: string;
  /** CPU を選ぶ欄の、英字のラベル */
  readonly rivalSelectLabel: string;
  /** 選んでいるカードに付ける札（色だけに頼らず、文字でも伝える） */
  readonly selectedTag: string;
  /** スタート画面の説明（2行）。0 で同時にスタートすること、記録をブラウザに保存すること */
  readonly startNoteSync: string;
  readonly startNoteStorage: string;
  readonly feedbackLink: string;
  readonly feedbackLinkNote: string;
  /** スマホ・タブレットで開いたときだけ出す注意（キーボードが無いと打てない） */
  readonly startTouchNotice: string;
  /** スマホ・タブレットで、押せないスタートボタンの下に出す一言 */
  readonly startTouchButtonNote: string;
  /** スタートボタン */
  readonly startButton: string;
  /** 「もう一度（同じお題）」ボタン */
  readonly retryButton: string;
  /** 「次のお題」ボタン */
  readonly nextButton: string;
  /** 「設定に戻る」ボタン（スタート画面に戻る。CPU の速さだけでなく試合の種類も選び直せるので、2026-12-30 に「速さを変える」から変えた） */
  readonly changeSpeedButton: string;
  /** スタート画面の、CPU の速さを選ぶ欄の見出し */
  readonly speedLegend: string;
  /** 速さの名前（3段階）。どの速さがどの名前かは、cpuSpeedName でまとめて引く */
  readonly speedSlow: string;
  readonly speedNormal: string;
  readonly speedFast: string;
  /** 成長する CPU の名前（スタート画面の4つ目の選択肢） */
  readonly speedGrowing: string;
  /** 成長する CPU のいまの速さ。value は WPM の数 */
  readonly growingNow: (value: string) => string;
  /** 成長する CPU をまだ作れないとき。value はあと何回遊べばよいか */
  readonly growingRemaining: (value: string) => string;
  /** 記録がまだ足りないときの、スタート画面のカードの文と、試合中のヘッダーの速さの代わり（calibration.ts） */
  readonly growingCalibrate: string;
  readonly calibratingWpm: string;
  readonly calibratingStatus: string;
  /** 到達した段位（matchRecord.ts） */
  readonly rankLabel: string;
  readonly rankName: (value: string) => string;
  readonly rankUp: (name: string) => string;
  /** 固定の速さで遊んでいて、成長する CPU の強さが決まった回の、主なボタン */
  readonly challengeGrowingButton: string;
  /** 結果の勝負の欄の下に出す、この回を成長する CPU に数えなかった理由（打ち始めが遅すぎた / 打つ速さが測れなかった） */
  readonly growthSkippedSlowStart: (value: string) => string;
  readonly growthSkippedNoWpm: string;
  /** 記録を読み込み中で、成長する CPU の速さがまだわからないとき */
  readonly growingLoading: string;
  /** 速さの値。value は WPM の数 */
  readonly wpmValue: (value: string) => string;
  /** お題が1つも無いとき（データの作り間違い） */
  readonly noTopics: string;
  /** 1試合の中で、CPU がいま何語目を打っているか（CPU が自分と違う語にいるとき）。value は「4 / 10」 */
  readonly cpuWordStatus: (value: string) => string;
  /** 結果の大きな文字（勝ち以外）。勝ちは resultWinBig */
  readonly resultDrawBig: string;
  readonly resultLoseBig: string;
  /** 効果音の切り替えボタン。ボタンの名前（読み上げ）と、いまの状態の表示 */
  readonly soundToggleLabel: string;
  readonly soundOn: string;
  readonly soundOff: string;
  /** スタート画面のカードの英字の札（SLOW など）と、一言の説明 */
  readonly speedSlowEn: string;
  readonly speedNormalEn: string;
  readonly speedFastEn: string;
  readonly speedGrowingEn: string;
  readonly speedSlowNote: string;
  readonly speedNormalNote: string;
  readonly speedFastNote: string;
  readonly speedGrowingNote: string;
  /** NEXT KEY の前に添える文字（英語の大文字のとき） */
  readonly shiftHint: string;
  /** 結果の「間違えやすいキー」の下に出す、Shift の押し間違いの行（キーの名前と、説明） */
  readonly shiftKeyName: string;
  readonly shiftMissLabel: string;
  /** 打つ言葉の切り替え（2026-11-18）。見出し（読み上げ用）と、2つの選択肢 */
  readonly languageLegend: string;
  readonly languageJa: string;
  readonly languageEn: string;
  /** RECORD 画面（記録の推移、2026-11-16）。スタート画面のボタン、見出し、戻るボタン */
  readonly recordButton: string;
  readonly recordEyebrow: string;
  readonly recordTitle: string;
  readonly recordBack: string;
  /** 記録が1つも無いとき */
  readonly recordEmpty: string;
  /** 記録を読み込み中のとき */
  readonly recordLoading: string;
  /** 上の4つの数の札と値。value は数 */
  readonly recordMatchesLabel: string;
  readonly recordWinLoss: (wins: string, losses: string, draws: string) => string;
  readonly recordDaysLabel: string;
  readonly recordStreakLabel: string;
  readonly recordBestLabel: string;
  readonly recordDaysValue: (value: string) => string;
  /** グラフの見出し、切り替え、凡例。読み上げ用の説明（最初と最後の値） */
  readonly recordChartTitle: string;
  readonly recordChartWpm: string;
  readonly recordChartAccuracy: string;
  readonly recordChartEach: string;
  readonly recordChartAverage: string;
  readonly recordChartCount: (value: string) => string;
  readonly recordChartFirst: (value: string) => string;
  readonly recordChartLast: (value: string) => string;
  /** 最近10試合とその前の10試合の比べ */
  readonly recordCompareTitle: string;
  readonly recordCompareRecent: string;
  readonly recordComparePrevious: string;
  readonly recordCompareNeedMore: (value: string) => string;
  /** 苦手キーの変化 */
  readonly recordWeakTitle: string;
  readonly recordWeakNone: string;
  readonly recordWeakBetter: string;
  readonly recordWeakWorse: string;
  readonly recordWeakSame: string;
  readonly recordWeakNoPrevious: string;
  readonly recordMissRate: (value: string) => string;
  /** 試合の種類をえらぶ欄（BATTLE RACE、2026-11-23）。見出し、2つの選択肢の札・名前・一言 */
  readonly modeSelectLabel: string;
  readonly modeLegend: string;
  readonly modeRaceEn: string;
  readonly modeRaceName: string;
  readonly modeRaceNote: string;
  readonly modeBattleEn: string;
  readonly modeBattleName: string;
  readonly modeBattleNote: string;
  /** 初めて BATTLE RACE を選んだときに出すルールの窓（BattleRulesDialog）。見出し、3つの項目の名前と説明、勝ち方、閉じるボタン、見直すボタン */
  readonly battleRulesTitle: string;
  readonly battleRulesAttackName: string;
  readonly battleRulesAttack: string;
  readonly battleRulesRushName: string;
  readonly battleRulesRush: string;
  readonly battleRulesGuardName: string;
  readonly battleRulesGuard: string;
  readonly battleRulesWin: string;
  readonly battleRulesClose: string;
  readonly battleRulesButton: string;
  /** はじめてのバトルの入り口（スタート画面）と、始める直前の案内（FirstBattleDialog） */
  readonly firstBattleLabel: string;
  readonly firstBattleHeading: string;
  readonly firstBattleButton: string;
  readonly firstBattleSetup: (opponent: string, language: string) => string;
  readonly firstBattleAttack: string;
  readonly firstBattleGuard: string;
  readonly firstBattleDetails: string;
  readonly firstBattleStart: string;
  /** 試合の種類や CPU を自分で選ぶ、いつものスタート画面に進むボタン */
  readonly customizeButton: string;
  /** 盤面のヘッダーに出す、BATTLE RACE の札 */
  readonly battleTag: string;
  /** コンボの欄。項目名、次の攻撃までの語の数（value）、攻撃が出たとき、上限で効かなかったとき */
  readonly labelCombo: string;
  readonly comboToAttack: (value: string) => string;
  /** 1語の中でミスしたときの、コンボの残り（comboView.ts の comboVisibleText）。見た目だけで、読み上げはしない */
  readonly comboLastChance: (value: string) => string;
  readonly comboBroken: string;
  readonly comboAttack: string;
  readonly comboAttackCapped: string;
  readonly comboAttackCpuFinished: string;
  /** お題のすぐ上の行に一瞬だけ大きく出す知らせ（battleCallout.ts の種類ごと） */
  readonly calloutAttackHit: string;
  readonly calloutAttackNoEffect: string;
  readonly calloutGuardWarning: string;
  readonly calloutGuardStart: string;
  readonly calloutGuardBlocked: string;
  readonly calloutRush: string;
  /** ガードの欄。項目名と、段階ごとの文（upcoming の value は何語目か） */
  readonly labelGuard: string;
  readonly guardUpcoming: (value: string) => string;
  readonly guardWarning: string;
  readonly guardActive: string;
  readonly guardActiveLastChance: string;
  readonly guardBlocked: string;
  readonly guardFailedRushing: string;
  readonly guardFailed: string;
  readonly guardCpuFinished: string;
  /** CPU が加速している間の札と、状態の文 */
  readonly cpuRushLabel: string;
  readonly cpuRushStatus: string;
  /** 結果の BATTLE の欄（コンボ攻撃の回数、ガードの結果、攻撃で稼いだ時間、加速で取られた時間） */
  readonly resultComboAttacksLabel: string;
  readonly resultGuardLabel: string;
  readonly resultGuardBlocked: string;
  readonly resultGuardFailed: string;
  readonly resultGuardFailedNoRush: string;
  readonly resultGuardNone: string;
  /** 勝ち負けの文のすぐ下に出す、攻撃とガードが勝負にどう効いたか（resultView.ts の buildBattleReasons、2026-12-30） */
  readonly reasonAttackHit: (seconds: string) => string;
  readonly reasonAttackNoEffect: string;
  readonly reasonAttackNone: string;
  readonly reasonGuardBlocked: string;
  readonly reasonGuardBlockedLate: string;
  readonly reasonGuardFailed: (seconds: string) => string;
  readonly reasonGuardFailedNoLoss: string;
  readonly reasonGuardFailedLate: string;
  /** 攻撃で稼いだ時間・加速で取られた時間（2026-12-20）。値は符号付きの秒（0 のときは seconds で符号なし） */
  readonly resultAttackGainLabel: string;
  readonly resultRushLossLabel: string;
  readonly secondsGained: (value: string) => string;
  readonly secondsLost: (value: string) => string;
}

const ja: Messages = {
  boardLabel: "タイピング練習",
  topicUnusable: (detail) => `このお題は使えない: ${detail}`,
  setupFailed: "準備に失敗した",
  nextKeyLabel: "次のキー: ",
  nextKeyNone: "なし",
  typingInProgress: (typed) => `（打ちかけ: ${typed}）`,
  spaceKey: "スペース",
  done: "完了！",
  countdownWait: "「スタート！」が出たら打とう",
  countdownGo: "スタート！",
  cpuLabel: "CPU",
  cpuFinished: "CPU ゴール",
  raceHeading: "CPU との勝負",
  racePlayerLabel: "あなた",
  raceCpuLabel: "CPU",
  raceGapLabel: "差",
  raceGrowthLabel: "成長する CPU",
  growthChange: (value) => `　${value}`,
  growthStarted: (value) => `${value} WPM からスタート`,
  growthTag: "成長！",
  growthSinceFirst: (first, diff) => `出会ったときは ${first} WPM。ここまで +${diff} 育った`,
  growthSinceFirstShort: (first, diff) => `出会ったときの ${first} から +${diff} 育った`,
  growthNext: (matches, wpm) => `あと ${matches} 回、${wpm} WPM 以上で打つと CPU が育つ`,
  growthNews: (from, to) => `CPU が成長した！ ${from} → ${to} WPM`,
  growthNewsStarted: (value) => `CPU の強さが決まった ${value} WPM`,
  storageFailed: "ブラウザの設定で、記録を保存できない。遊ぶのは続けられるよ",
  resultWeakHitsLabel: "弱点ヒット",
  resultWeakKeysHeading: "いまの苦手キーは CPU の弱点",
  cpuStunnedLabel: "ひるみ！",
  cpuStunnedStatus: "CPU がひるんだ！",
  weakLegend: (value) => `CPU の弱点は、あなたの苦手な ${value}。ミスなしで打つと CPU がひるむ`,
  weakSpentLegend: "この試合の弱点は使い切った。ここからは速さで勝負！",
  weakHitStun: (value) => ` ひるみ ${value} 秒`,
  labelTarget: "TARGET",
  labelVs: "VS",
  labelNextKey: "NEXT KEY",
  labelMiss: "MISS",
  labelWeakHit: "WEAK HIT",
  labelResult: "RESULT",
  resultWinBig: "WIN!",
  labelTime: "TIME",
  labelReaction: "REACTION",
  labelWpm: "WPM",
  labelWpmNote: "打つ速さ",
  labelAccuracy: "ACCURACY",
  categoryIt: "IT用語",
  categoryJobHunting: "就活",
  categorySports: "スポーツ",
  categoryGames: "ゲーム",
  categoryEntertainment: "娯楽",
  categoryPhrase: "ひとこと",
  raceWin: (gap) => `勝ち！ CPU より ${gap} 秒速かった`,
  raceDraw: "同着！ いい勝負",
  raceLoseClose: (gap) => `惜しい！ あと ${gap} 秒。もう一度で追いつこう`,
  raceLoseFar: (gap) => `最後まで打ち切れたね！ CPU との差は ${gap} 秒。少しずつ縮めていこう`,
  keyCorrect: (key) => `OK ${key}`,
  keyMiss: (key) => `✕ ミス。${key} は違うよ`,
  keyMissExpected: (key) => `　正しくは ${key}`,
  imeHint: "日本語入力がオンだと反応しない。半角英数にしてから打ってね。",
  imeOnWarning: "！ 日本語入力がオンになっているよ。半角英数に切り替えると打てるよ",
  capsLockWarning: "！ CapsLock がオンになっているよ。オフにすると打てるよ",
  resultHeading: "結果",
  resultTimeLabel: "タイム",
  resultReactionLabel: "反応",
  resultWpmLabel: "WPM",
  resultAccuracyLabel: "正確率",
  resultMissLabel: "ミス数",
  seconds: (value) => `${value} 秒`,
  percent: (value) => `${value}%`,
  times: (value) => `${value} 回`,
  notAvailable: "—",
  resultMissKeysHeading: "間違えやすいキー",
  noMissKeys: "ミスなし",
  topicCounter: (value) => `WORD ${value}`,
  logoKey: "KEY",
  logoStriker: "STRIKER",
  imeBadge: "IME OFF で遊んでね",
  startEyebrow: "TYPING RACE",
  startSubtitle: "あなたと同じ速さで強くなるライバル",
  rivalSelectLabel: "RIVAL SELECT",
  selectedTag: "選択中",
  startNoteSync: "1試合は10語。3・2・1 の 0 で、あなたと CPU が同時にスタート。止まらずに打ち切れ",
  startNoteStorage: "記録はこのブラウザの中に保存されて、成長する CPU の強さになるよ",
  feedbackLink: "感想を送る",
  feedbackLinkNote: "感想や不具合を送る。GitHub が別のタブで開く",
  // 「タブレットでは打てない」と言い切らない。キーボードをつないだタブレットなら打てるため（公開前レビューの追記、2026-11-07）
  startTouchNotice: "このゲームはキーボードで打って遊ぶよ。画面に出るキーボードでは打てないので、PC か、キーボードをつないだ端末で開いてね",
  startTouchButtonNote: "キーボードのある端末で開いてね",
  startButton: "スタート",
  retryButton: "もう一度",
  nextButton: "次の試合",
  changeSpeedButton: "設定に戻る",
  speedLegend: "CPU の速さをえらぶ",
  speedSlow: "ゆっくり",
  speedNormal: "ふつう",
  speedFast: "はやい",
  speedGrowing: "成長する CPU",
  growingNow: (value) => `いま ${value} WPM`,
  growingRemaining: (value) => `あと ${value} 回で強さが決まる`,
  growingCalibrate: "最初の3語で合わせる",
  calibratingWpm: "計測中",
  calibratingStatus: "CPU があなたの速さを計測中",
  rankLabel: "段位",
  rankName: (value) => `${value} WPM 級`,
  rankUp: (name) => `昇格！ ${name}`,
  challengeGrowingButton: "成長する CPU に挑む",
  // 「遅かった」と言うと責められている感じになるので、決まりと次にどうするかだけを伝える（Claude Code のレビュー、2026-11-07）
  growthSkippedSlowStart: (value) =>
    `スタートから ${value} 秒たってから打ち始めた試合は、成長する CPU に数えないよ。次は合図ですぐ打ってみよう`,
  growthSkippedNoWpm: "打つ速さが測れなかったので、今回は成長する CPU に数えていないよ",
  growingLoading: "記録を読み込み中",
  wpmValue: (value) => `${value} WPM`,
  noTopics: "お題がありません",
  cpuWordStatus: (value) => `CPU は ${value} 語目`,
  resultDrawBig: "DRAW",
  resultLoseBig: "LOSE",
  soundToggleLabel: "効果音",
  soundOn: "SOUND ON",
  soundOff: "SOUND OFF",
  speedSlowEn: "SLOW",
  speedNormalEn: "NORMAL",
  speedFastEn: "FAST",
  speedGrowingEn: "GROWING",
  speedSlowNote: "まずは慣れたい人に",
  speedNormalNote: "いちばん標準の相手",
  speedFastNote: "腕に自信がある人に",
  speedGrowingNote: "あなたの記録に合わせて強くなる",
  shiftHint: "SHIFT +",
  shiftKeyName: "SHIFT",
  shiftMissLabel: "の押し間違い",
  languageLegend: "打つ言葉",
  languageJa: "日本語",
  languageEn: "ENGLISH",
  recordButton: "記録を見る",
  recordEyebrow: "RECORD",
  recordTitle: "あなたの記録",
  recordBack: "戻る",
  recordEmpty: "まだ記録がない。1試合遊ぶと、ここに打つ速さの移り変わりが出る",
  recordLoading: "記録を読み込み中",
  recordMatchesLabel: "遊んだ試合",
  recordWinLoss: (wins, losses, draws) => `${wins}勝 ${losses}敗 ${draws}分`,
  recordDaysLabel: "遊んだ日",
  recordStreakLabel: "連続",
  recordBestLabel: "最高 WPM",
  recordDaysValue: (value) => `${value} 日`,
  recordChartTitle: "移り変わり",
  recordChartWpm: "打つ速さ",
  recordChartAccuracy: "正確率",
  recordChartEach: "1試合ごと",
  recordChartAverage: "最近10試合の平均",
  recordChartCount: (value) => `最近 ${value} 試合のグラフ`,
  recordChartFirst: (value) => `最初は ${value}`,
  recordChartLast: (value) => `最後は ${value}`,
  recordCompareTitle: "最近10試合と、その前の10試合",
  recordCompareRecent: "最近",
  recordComparePrevious: "その前",
  recordCompareNeedMore: (value) => `あと ${value} 試合で、その前の10試合と比べられる`,
  recordWeakTitle: "苦手キーの変化",
  recordWeakNone: "苦手キーはまだない。ミスが少ないか、試合がまだ足りない",
  recordWeakBetter: "減った",
  recordWeakWorse: "増えた",
  recordWeakSame: "変わらない",
  recordWeakNoPrevious: "比べる記録がまだない",
  recordMissRate: (value) => `ミス率 ${value}%`,
  modeSelectLabel: "MODE SELECT",
  modeLegend: "あそび方をえらぶ",
  modeRaceEn: "RACE",
  modeRaceName: "通常レース",
  modeRaceNote: "10語を CPU より先に打ち切る",
  modeBattleEn: "BATTLE",
  modeBattleName: "BATTLE RACE",
  // 数（3語・ミス1回まで）は battleRace.ts の COMBO_WORDS_PER_ATTACK・COMBO_MISSES_ALLOWED・GUARD_MISSES_ALLOWED と合わせる
  modeBattleNote: "ミス1回までの語が3つ続くと攻撃。予告が来たら、ミス1回までならガード",
  // 数（3語・ミス1回まで・2打・6打）は battleRace.ts の COMBO_WORDS_PER_ATTACK・COMBO_MISSES_ALLOWED・
  // COMBO_ATTACK_STUN_MS・GUARD_MISSES_ALLOWED・CPU_RUSH_MS と合わせる
  battleRulesTitle: "BATTLE RACE のルール",
  battleRulesAttackName: "攻撃する",
  // 打数は battleRace.ts の EFFECT_BASE_WPM のとき1打 250ミリ秒として、COMBO_ATTACK_STUN_MS と BATTLE_STUN_TOTAL_CAP_MS を割ったもの
  battleRulesAttack: "ミス1回までで語を3つ続けて打ち切ると COMBO ATTACK。CPU が2打ぶんひるむ。ひるむのは弱点の ◆ と合わせて1試合6打ぶんまで",
  battleRulesRushName: "攻撃される",
  // 何語目か（4〜7語目）は battleRace.ts の GUARD_WORD_EARLIEST・GUARD_WORD_LATEST と合わせる
  battleRulesRush: "1試合に1回、4〜7語目のどれかで CPU が加速攻撃をしてくる。何語目かは、試合の画面の GUARD の欄に最初から出ている",
  battleRulesGuardName: "守る",
  battleRulesGuard: "その語をミス1回までで打ち切ればガード成功。2回ミスすると CPU がしばらく加速する",
  battleRulesWin: "先に10語を打ち切った方の勝ち。起きたことは、打っている言葉の上に大きく出る",
  battleRulesClose: "分かった",
  battleRulesButton: "ルール",
  firstBattleLabel: "FIRST BATTLE",
  firstBattleHeading: "正確に打って、CPU に攻撃しよう",
  firstBattleButton: "はじめてのバトル",
  firstBattleSetup: (opponent, language) => `相手は固定の CPU、${opponent}。打つ言葉は ${language}、全部で10語`,
  // 数（3語・ミス1回まで）は battleRace.ts の COMBO_WORDS_PER_ATTACK・COMBO_MISSES_ALLOWED・GUARD_MISSES_ALLOWED と合わせる
  firstBattleAttack: "各語ミス1回までで3語続けると、CPU に攻撃",
  firstBattleGuard: "予告された語は、ミス1回まででガード",
  firstBattleDetails: "詳しいルールを読む",
  firstBattleStart: "バトル開始",
  customizeButton: "自分で設定して遊ぶ",
  battleTag: "BATTLE",
  labelCombo: "COMBO",
  comboToAttack: (value) => `あと ${value} 語で攻撃。ミスは1回まで`,
  comboLastChance: (value) => `あと ${value} 語。もうミスできない`,
  comboBroken: "この語は外れ。次から数え直し",
  comboAttack: "COMBO ATTACK！ CPU がひるんだ",
  comboAttackCapped: "COMBO ATTACK！ でも、ひるみの上限で効かなかった",
  comboAttackCpuFinished: "COMBO ATTACK！ でも、CPU はもうゴールしている",
  // 数（2打・ミス1回まで）は battleRace.ts の COMBO_ATTACK_STUN_MS・GUARD_MISSES_ALLOWED・CPU_RUSH_MS と合わせる
  calloutAttackHit: "COMBO ATTACK！ CPU が2打ぶんひるんだ",
  calloutAttackNoEffect: "COMBO ATTACK！ でも効かなかった",
  calloutGuardWarning: "次の語で CPU の加速攻撃！",
  calloutGuardStart: "ガード！ この語はミス1回まで",
  calloutGuardBlocked: "ガード成功！ 加速を防いだ",
  calloutRush: "ガード失敗… CPU が加速",
  labelGuard: "GUARD",
  guardUpcoming: (value) => `${value} 語目に CPU の加速攻撃が来る`,
  // 数（ミス1回まで）は battleRace.ts の GUARD_MISSES_ALLOWED と合わせる
  guardWarning: "！ 次の語で CPU の加速攻撃。ミス1回までならガードできる",
  guardActive: "この語をミス1回までで打ち切ればガード",
  guardActiveLastChance: "！ もうミスできない。このまま打ち切ればガード",
  guardFailedRushing: "ガード失敗… CPU が加速中",
  guardFailed: "ガード失敗。CPU が加速した",
  guardBlocked: "ガード成功！ 加速攻撃を防いだ",
  guardCpuFinished: "CPU がゴールしたので、加速攻撃はなし",
  cpuRushLabel: "加速！",
  cpuRushStatus: "CPU が加速している！",
  reasonAttackHit: (seconds) => `コンボ攻撃で CPU を ${seconds} 秒足止めした`,
  reasonAttackNoEffect: "コンボ攻撃は出たが、CPU のタイムには効かなかった",
  reasonAttackNone: "コンボ攻撃は出なかった。ミス1回までで3語続けると出る",
  reasonGuardBlocked: "ガード成功。CPU の加速を防いだ",
  reasonGuardBlockedLate: "ガードはできたが、CPU はもうゴールしていた",
  reasonGuardFailed: (seconds) => `ガード失敗。CPU が加速して ${seconds} 秒縮めた`,
  reasonGuardFailedNoLoss: "ガード失敗。CPU は加速したが、タイムはほぼ同じ",
  reasonGuardFailedLate: "ガード失敗。CPU はもうゴールしていて、加速はなし",
  resultComboAttacksLabel: "COMBO ATTACK",
  resultGuardLabel: "GUARD",
  resultGuardBlocked: "成功",
  resultGuardFailed: "失敗",
  resultGuardFailedNoRush: "失敗、加速はなし",
  resultGuardNone: "なし",
  resultAttackGainLabel: "攻撃で稼いだ時間",
  resultRushLossLabel: "加速で取られた時間",
  secondsGained: (value) => `+${value} 秒`,
  // 引き算の記号は、ハイフンではなくマイナス記号（−）。ハイフンだと細くて見落としやすい
  secondsLost: (value) => `−${value} 秒`,
};

/**
 * 言語ごとの辞書。Record<Locale, Messages> にしておくと、
 * Locale に言語を足したのに辞書を足し忘れたとき、型エラーで気づける
 */
const dictionaries: Record<Locale, Messages> = { ja };

/** いま使う言語。言語の切り替えを作るまでは、日本語に固定する */
export const DEFAULT_LOCALE: Locale = "ja";

export function getMessages(locale: Locale = DEFAULT_LOCALE): Messages {
  return dictionaries[locale];
}

/** CPU の速さの名前。switch で全部の種類を書くので、種類を足して書き忘れると型エラーになる */
/** お題のカテゴリの名前。switch で全部の種類を書くので、種類を足して書き忘れると型エラーになる */
export function categoryName(category: TopicCategory, m: Messages): string {
  switch (category) {
    case "it":
      return m.categoryIt;
    case "jobHunting":
      return m.categoryJobHunting;
    case "sports":
      return m.categorySports;
    case "games":
      return m.categoryGames;
    case "entertainment":
      return m.categoryEntertainment;
    case "phrase":
      return m.categoryPhrase;
  }
}

export function cpuSpeedName(id: CpuSpeedId, m: Messages): string {
  switch (id) {
    case "slow":
      return m.speedSlow;
    case "normal":
      return m.speedNormal;
    case "fast":
      return m.speedFast;
  }
}

/** キーを画面に出すときの呼び名。スペースは見えないので、名前に置きかえる */
export function describeKey(key: string, m: Messages): string {
  return key === " " ? m.spaceKey : key;
}
