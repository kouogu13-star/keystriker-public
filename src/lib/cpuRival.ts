// CPU ライバルの進み方を計算する。
// CPU は、お題を「画面に見せている打ち方」で打つ。動き方は1つだけ（おぐこう確定 2026-10-23）:
//   反応時間（reactionMs）の時刻に1キー目を押し、その後は決まった速さ（WPM）のまま一定のペースで打つ。
//   k キー目を押すのは「反応時間 + (k − 1) × 1キーの時間」。1キーの時間 = 60,000 ÷ (WPM × 5) ミリ秒
// 固定の3段階（反応 0.4秒）も、成長する CPU（自分の記録から決めた反応時間と WPM）も、この同じ関数で動かす。
// 自分の打つ速さを「最初に押したキーから」測るのと、ぴったり同じ形にするため（sessionRecord.ts の typingWpm）。
// 進み方が変わるのは、止まる区間（◆ のひるみ、BATTLE RACE のコンボ攻撃）と、加速の区間（BATTLE RACE の加速攻撃）だけ。
// どちらも「CPU が進めた時間」を数え直すだけで、1キーの時間（速さ）そのものは変えない。
// 画面に依存しない純粋な関数にして、「経過時間 → いま何かな目か」を単体テストで確かめる。
// 位置は毎回「経過時間」から計算し直す（前の位置に足していかない）。
// タブを裏に回して画面の更新が止まっても、ずれがたまらず、戻った瞬間に正しい位置へ飛ぶため。

/** 1単語を5打と数える（stats.ts の WPM と同じ物差しにする） */
const KEYS_PER_WORD = 5;
const MS_PER_MINUTE = 60_000;

/** CPU の動き方。速さと、1キー目を押すまでの時間 */
export interface CpuPace {
  /** 打つ速さ（WPM）。0 より大きい数 */
  readonly wpm: number;
  /** カウントダウンの 0 から、1キー目を押すまでのミリ秒。0 以上 */
  readonly reactionMs: number;
}

/**
 * CPU が止まっている時間の区間（カウントダウンの 0 からのミリ秒。start 以上 end 未満）。
 * C2「苦手キーが敵の弱点」で、弱点を正しく打つと CPU が少し止まる（おぐこう確定 2026-10-26）
 */
export interface StunInterval {
  readonly startMs: number;
  readonly endMs: number;
}

/**
 * 弱点を打った時刻の一覧から、CPU が止まっている区間を作る。
 * 止まっている途中にまた弱点を打ったら、その時点から stunMs に延ばし直す（足さない。おぐこう確定 2026-10-26）。
 * つまり「打った時刻から stunMs の区間」を全部重ねて、つながったものは1つにまとめる。
 * 例: 1000 と 1100 に打ち、stunMs が 200 なら、止まるのは 1000〜1300 の1区間（300ミリ秒。400 にはしない）
 * @param stunStartsMs 弱点を打った時刻（0 からのミリ秒）。順番はばらばらでもよい
 * @param stunMs 1回で止まる時間（cpuSpeed.ts の WEAK_POINT_STUN_MS）
 * @param totalCapMs 1試合で止まれる時間の合計の上限（cpuSpeed.ts の WEAK_POINT_STUN_TOTAL_CAP_MS）。
 *   苦手キーが e・k のような頻出キーだと弱点が多すぎて、勝負がひるみだけで決まってしまったため（おぐこう確定 2026-11-07）。
 *   上限に届いたら、その先の区間は切り詰めるか捨てる。省略すると上限なし
 */
export function stunIntervals(
  stunStartsMs: readonly number[],
  stunMs: number,
  totalCapMs: number = Number.POSITIVE_INFINITY,
): StunInterval[] {
  return stunIntervalsOf(
    stunStartsMs.map((startMs) => ({ startMs, lengthMs: stunMs })),
    totalCapMs,
  );
}

/** ひるみ1回分。止まり始める時刻（0 からのミリ秒）と、止まる長さ */
export interface StunHit {
  readonly startMs: number;
  readonly lengthMs: number;
}

/**
 * 長さの違うひるみ（BATTLE RACE の ◆ 0.2秒とコンボ攻撃 0.5秒、2026-11-23）をまとめて、止まっている区間を作る。
 * 重ね方と上限のかけ方は stunIntervals と同じ（止まっている途中のひるみは延ばし直す。足さない）
 * @param hits ひるみの一覧。順番はばらばらでもよい
 * @param totalCapMs 1試合で止まれる時間の合計の上限。上限に届いたら、その先の区間は切り詰めるか捨てる
 */
export function stunIntervalsOf(hits: readonly StunHit[], totalCapMs: number = Number.POSITIVE_INFINITY): StunInterval[] {
  const merged = mergeStuns(hits);
  const capped: StunInterval[] = [];
  let remaining = Math.max(0, totalCapMs);
  for (const stun of merged) {
    if (remaining <= 0) {
      break;
    }
    const length = Math.min(stun.endMs - stun.startMs, remaining);
    capped.push({ startMs: stun.startMs, endMs: stun.startMs + length });
    remaining -= length;
  }
  return capped;
}

/** 止まっている時間の合計（ミリ秒）。弱点を打ったのに合計が増えなければ、上限に届いていて CPU はひるんでいない */
export function totalStunMs(stuns: readonly StunInterval[]): number {
  return stuns.reduce((sum, stun) => sum + (stun.endMs - stun.startMs), 0);
}

/**
 * 打った時刻から stunMs の区間を重ね、つながったものを1つにまとめる（上限はまだかけない）。
 * 時刻と長さは整数のミリ秒に丸めてから使う。打った時刻（event.timeStamp）は 12345.678 のような小数で、
 * (start + 200) - start が 200 ちょうどにならないことがある。すると5回の合計が 999.9999999999991 になり、
 * 「使い切った」の判定（合計 >= 上限）が外れて ◆ が ◇ に変わらず、上限の後にひるみの音が鳴ることもあった
 * （公開前レビュー 3-1、2026-11-07）。1ミリ秒未満のずれは遊んでいても分からない
 */
function mergeStuns(hits: readonly StunHit[]): StunInterval[] {
  // 数でない時刻や長さのひるみは使わない（区間の端が NaN になると、後の計算が全部くずれるため）
  const sorted = hits
    .filter((hit) => Number.isFinite(hit.startMs) && Number.isFinite(hit.lengthMs))
    .map((hit) => ({ start: Math.round(hit.startMs), length: Math.max(0, Math.round(hit.lengthMs)) }))
    .sort((a, b) => a.start - b.start);
  const intervals: StunInterval[] = [];
  for (const { start, length } of sorted) {
    const end = start + length;
    const last = intervals[intervals.length - 1];
    if (last !== undefined && start <= last.endMs) {
      // 止まっている途中（か、止まり終わったちょうどその時）に打った。終わりを延ばし直す
      intervals[intervals.length - 1] = { startMs: last.startMs, endMs: Math.max(last.endMs, end) };
    } else if (end > start) {
      intervals.push({ startMs: start, endMs: end });
    }
  }
  return intervals;
}

/**
 * CPU が速く進む区間（BATTLE RACE の加速攻撃。おぐこう確定 2026-11-23）。区間の中では rate 倍の速さで進む。
 * 止まっている区間と重なったところは、止まる方を優先する（ひるんでいる間は加速していても進まない）。
 * 加速の区間どうしは重ならない前提（1試合に1回）。重なったら、先に見つかった方の rate を使う
 */
export interface RushInterval {
  readonly startMs: number;
  readonly endMs: number;
  /** 進む速さの倍率。0 より大きい有限の数でないものは使わない */
  readonly rate: number;
}

/** CPU の進む速さが 1 倍でない区間（止まる = 0 倍、加速 = rate 倍）。重ならず、時刻の順に並ぶ */
interface RateSegment {
  readonly startMs: number;
  readonly endMs: number;
  readonly rate: number;
}

function isUsableRush(rush: RushInterval): boolean {
  return Number.isFinite(rush.startMs) && Number.isFinite(rush.endMs) && Number.isFinite(rush.rate) && rush.rate > 0;
}

/** ある時刻の CPU の進む速さの倍率 */
function rateAt(ms: number, stuns: readonly StunInterval[], rushes: readonly RushInterval[]): number {
  if (stuns.some((stun) => stun.startMs <= ms && ms < stun.endMs)) {
    return 0;
  }
  const rush = rushes.find((item) => isUsableRush(item) && item.startMs <= ms && ms < item.endMs);
  return rush?.rate ?? 1;
}

/**
 * 止まる区間と加速の区間から、速さが 1 倍でない区間の並びを作る。
 * 加速が無いとき（通常レース）は、止まる区間をそのまま 0 倍の区間にする（今までの計算と同じ結果になる）
 */
function rateSegments(stuns: readonly StunInterval[], rushes: readonly RushInterval[]): RateSegment[] {
  const usableRushes = rushes.filter(isUsableRush);
  if (usableRushes.length === 0) {
    return stuns.map((stun) => ({ startMs: stun.startMs, endMs: stun.endMs, rate: 0 }));
  }
  // 区間の端を全部並べ、端と端の間ごとに速さを決める
  const points = [...new Set([...stuns, ...usableRushes].flatMap((item) => [item.startMs, item.endMs]))].sort(
    (a, b) => a - b,
  );
  const segments: RateSegment[] = [];
  for (let index = 0; index + 1 < points.length; index += 1) {
    const startMs = points[index];
    const endMs = points[index + 1];
    if (startMs === undefined || endMs === undefined) {
      continue;
    }
    const rate = rateAt(startMs, stuns, usableRushes);
    if (rate === 1) {
      continue;
    }
    const last = segments[segments.length - 1];
    if (last !== undefined && last.endMs === startMs && last.rate === rate) {
      segments[segments.length - 1] = { ...last, endMs };
    } else {
      segments.push({ startMs, endMs, rate });
    }
  }
  return segments;
}

/** 0 から elapsedMs までに CPU が進めた時間。止まっていた分は引き、加速していた分は足す */
function activeMsAt(elapsedMs: number, segments: readonly RateSegment[]): number {
  let active = elapsedMs;
  for (const segment of segments) {
    if (segment.startMs >= elapsedMs) {
      break;
    }
    active += (segment.rate - 1) * (Math.min(segment.endMs, elapsedMs) - segment.startMs);
  }
  return active;
}

/** CPU が進めた時間が activeMs になる、0 からの本当の時刻。止まっていた分だけ後ろに、加速していた分だけ前にずれる */
function realMsForActive(activeMs: number, segments: readonly RateSegment[]): number {
  let real = 0;
  let active = 0;
  for (const segment of segments) {
    // 次の区間までにふつうの速さで進める時間で足りるなら、そこで着く
    if (activeMs - active <= segment.startMs - real) {
      return real + (activeMs - active);
    }
    active += segment.startMs - real;
    real = segment.startMs;
    // 区間の中で着くなら、その速さで割り戻す（止まっている区間では進まないので、着かない）
    const gained = (segment.endMs - segment.startMs) * segment.rate;
    if (segment.rate > 0 && activeMs - active <= gained) {
      return real + (activeMs - active) / segment.rate;
    }
    active += gained;
    real = segment.endMs;
  }
  return real + (activeMs - active);
}

/** いま CPU が加速しているか（「加速！」を出すのに使う）。止まっている間は、加速の区間の中でも false */
export function isCpuRushingAt(
  elapsedMs: number,
  rushes: readonly RushInterval[],
  stuns: readonly StunInterval[] = [],
): boolean {
  const rate = rateAt(elapsedMs, stuns, rushes);
  return rate > 1;
}

/** 次に加速が始まるか終わるまでのミリ秒（切り上げ）。この先に加速の端が無ければ null（表示を切り替える時刻に使う） */
export function rushBoundaryInMs(elapsedMs: number, rushes: readonly RushInterval[]): number | null {
  const ahead = rushes
    .filter(isUsableRush)
    .flatMap((rush) => [rush.startMs, rush.endMs])
    .filter((ms) => ms > elapsedMs);
  return ahead.length === 0 ? null : Math.ceil(Math.min(...ahead) - elapsedMs);
}

/** いま CPU が止まっているか（「ひるみ！」を出すのに使う） */
export function isCpuStunnedAt(elapsedMs: number, stuns: readonly StunInterval[]): boolean {
  return stuns.some((stun) => stun.startMs <= elapsedMs && elapsedMs < stun.endMs);
}

/** いま止まっているなら、止まり終わるまでのミリ秒（切り上げ）。止まっていなければ null */
export function stunEndsInMs(elapsedMs: number, stuns: readonly StunInterval[]): number | null {
  const current = stuns.find((stun) => stun.startMs <= elapsedMs && elapsedMs < stun.endMs);
  return current === undefined ? null : Math.ceil(current.endMs - elapsedMs);
}

/** CPU の速さ（WPM）が、正の有限の数でないとき（使い方のミス） */
export class InvalidWpmError extends Error {
  readonly wpm: number;

  constructor(wpm: number) {
    super(`CPU の速さは 0 より大きい数にしてください: ${wpm}`);
    this.name = "InvalidWpmError";
    this.wpm = wpm;
  }
}

/** CPU の反応時間が、0 以上の有限の数でないとき（使い方のミス） */
export class InvalidReactionError extends Error {
  readonly reactionMs: number;

  constructor(reactionMs: number) {
    super(`CPU の反応時間は 0 以上の数にしてください: ${reactionMs}`);
    this.name = "InvalidReactionError";
    this.reactionMs = reactionMs;
  }
}

function assertValidWpm(wpm: number): void {
  if (!Number.isFinite(wpm) || wpm <= 0) {
    throw new InvalidWpmError(wpm);
  }
}

function assertValidPace(pace: CpuPace): void {
  assertValidWpm(pace.wpm);
  if (!Number.isFinite(pace.reactionMs) || pace.reactionMs < 0) {
    throw new InvalidReactionError(pace.reactionMs);
  }
}

/**
 * CPU が1秒に打つキーの数（WPM × 5 ÷ 60）
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 */
export function cpuKeysPerSecond(wpm: number): number {
  assertValidWpm(wpm);
  return (wpm * KEYS_PER_WORD) / 60;
}

/**
 * k キー目（1 始まり）を押す時刻（カウントダウンの 0 からのミリ秒）。
 * 呼ぶ前に assertValidPace で確かめておくこと
 */
function keyPressedAtMs(pace: CpuPace, key: number): number {
  return pace.reactionMs + (Math.max(0, key - 1) * MS_PER_MINUTE) / (pace.wpm * KEYS_PER_WORD);
}

/**
 * CPU が、いま何かな打ち切ったか。
 * @param elapsedMs カウントダウンの 0 からの経過ミリ秒。反応時間より前は 0かな
 * @param pace CPU の動き方
 * @param progress 画面に見せている打ち方で、1キーごとの「打ち切ったかなの数」（shownStrokeProgress の返り値）
 * @param stuns CPU が止まっている区間（stunIntervals）。止まっている間は進まない
 * @param rushes CPU が加速している区間（BATTLE RACE の加速攻撃）。通常レースでは空
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 * @throws InvalidReactionError reactionMs がマイナス、または数でないとき
 */
export function cpuKanaAt(
  elapsedMs: number,
  pace: CpuPace,
  progress: readonly number[],
  stuns: readonly StunInterval[] = [],
  rushes: readonly RushInterval[] = [],
): number {
  assertValidPace(pace);
  // 止まっていた時間を引き、加速していた分を足した「CPU が進めた時間」で、位置を計算する
  const activeMs = activeMsAt(elapsedMs, rateSegments(stuns, rushes));
  if (!(activeMs >= pace.reactionMs)) {
    // 反応時間より前（と、数でない時間）は、まだ1キーも押していない
    return 0;
  }
  // 反応時間に1キー目、その後は1キーの時間ごとに1キーずつ。
  // 小数の秒 × キー数/秒 にすると誤差が出るので、ミリ秒のまま掛けてから、最後に1回だけ割る
  const typedKeys = 1 + Math.floor(((activeMs - pace.reactionMs) * pace.wpm * KEYS_PER_WORD) / MS_PER_MINUTE);
  const index = Math.min(typedKeys, progress.length) - 1;
  // お題が空なら、0かな
  return index < 0 ? 0 : (progress[index] ?? 0);
}

/**
 * CPU の位置（何かな目か）が、次に変わるまでのミリ秒。もう変わらない（打ち切った）なら null。
 * 画面は、この時間だけ待ってから CPU のカーソルを動かす。1秒に何十回も描き直さずに済み、
 * 動く時刻もずれない（「スタート！」の表示と同じ考え方。raceFlow.ts の nextDisplayChangeMs）
 * @param elapsedMs カウントダウンの 0 からの経過ミリ秒
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 * @throws InvalidReactionError reactionMs がマイナス、または数でないとき
 */
export function cpuNextChangeMs(
  elapsedMs: number,
  pace: CpuPace,
  progress: readonly number[],
  stuns: readonly StunInterval[] = [],
  rushes: readonly RushInterval[] = [],
): number | null {
  const current = cpuKanaAt(elapsedMs, pace, progress, stuns, rushes);
  // 「ん」の nn の1打目のように、キーを打ってもかなの数が増えないところは飛ばして、次に増えるキーを探す
  const nextIndex = progress.findIndex((kana) => kana > current);
  if (nextIndex < 0) {
    return null;
  }
  // nextIndex 番目（0 始まり）のキーは、(nextIndex + 1) キー目。それを押す時刻まで待つ。
  // 切り上げて整数のミリ秒にし、待った後に確実に次の位置へ進んでいるようにする
  // 止まっている区間があれば、その分だけ後ろにずれた本当の時刻にする（加速していれば前にずれる）
  const changeAtMs = realMsForActive(keyPressedAtMs(pace, nextIndex + 1), rateSegments(stuns, rushes));
  return Math.max(0, Math.ceil(changeAtMs - Math.max(0, elapsedMs)));
}

/**
 * CPU がお題を打ち切るまでの、カウントダウンの 0 からのミリ秒（CPU のタイム）。
 * 最後のキーを押す時刻 = 反応時間 + (キー数 − 1) × 1キーの時間 + CPU がゴールする前に実際に止まっていた時間の合計。
 * 止まっていた時間は、重なった分を二重に数えない（stunIntervals でまとめてある）。
 * ゴールした後に始まった区間は、足さない（おぐこう確定 2026-10-26）
 * @param pace CPU の動き方
 * @param totalKeys 画面に見せている打ち方のキー数（shownStrokeProgress の返り値の長さ）
 * @param stuns CPU が止まっている区間（stunIntervals）
 * @param rushes CPU が加速している区間（BATTLE RACE の加速攻撃）。ゴールした後に始まった区間は、タイムに効かない
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 * @throws InvalidReactionError reactionMs がマイナス、または数でないとき
 */
export function cpuFinishMs(
  pace: CpuPace,
  totalKeys: number,
  stuns: readonly StunInterval[] = [],
  rushes: readonly RushInterval[] = [],
): number {
  assertValidPace(pace);
  return realMsForActive(keyPressedAtMs(pace, totalKeys), rateSegments(stuns, rushes));
}
