// 本物のお題で作った1試合を通して、CPU の進み方とひるみを確かめる（2026-11-11）。
// cpuRival.test.ts は短いお題と整数の時刻が中心なので、ここでは画面と同じ材料
// （お題から選んだ10語、小数の時刻、ひるみの合計の上限）で、決まりが崩れないことを見る。
// 公開前レビュー（docs/review/20261107-prepublish.md）で「テストが薄い」と指摘された、
// 小数の時刻での CPU の位置とタイムもここで守る。

import { describe, expect, it } from "vitest";
import { HEAVY_TEST_TIMEOUT_MS } from "./testTimeouts";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { shownStrokeProgress } from "../engines/japanese/basicStrokes";
import { cpuFinishMs, cpuKanaAt, cpuNextChangeMs, stunIntervals, totalStunMs, type CpuPace } from "./cpuRival";
import { CPU_SPEEDS, cpuPaceOf, WEAK_POINT_STUN_MS, WEAK_POINT_STUN_TOTAL_CAP_MS } from "./cpuSpeed";
import { japaneseKit } from "./languageKit";
import { buildMatchCourse, MATCH_WORDS, pickPracticeItems, seededRandom, type MatchCourse } from "./match";
import { TOPICS, type Topic } from "./topics";
import { weakKanaIndexes } from "./weakPoints";

const STUN = WEAK_POINT_STUN_MS;
const CAP = WEAK_POINT_STUN_TOTAL_CAP_MS;

/** 固定の3段階と、成長する CPU の形（WPM は整数、反応時間は 0.1秒単位）の動き方 */
const PACES: readonly CpuPace[] = [
  ...CPU_SPEEDS.map((speed) => cpuPaceOf(speed.id)),
  { wpm: 41, reactionMs: 300 },
  { wpm: 58, reactionMs: 700 },
  { wpm: 97, reactionMs: 200 },
];

interface Match {
  readonly topics: readonly Topic[];
  readonly course: MatchCourse;
}

/** 試合の番号から、本物のお題で10語の試合を作る（画面の TypingGame と同じ選び方） */
function matchOf(seed: number, weakKeys: readonly string[] = []): Match {
  const topics = pickPracticeItems(TOPICS, seed, { practiceKeys: weakKeys, avoidIds: [] }, (topic) => japaneseKit.typedKeys(topic.reading));
  const course = buildMatchCourse(topics.map((topic) => shownStrokeProgress(topic.reading)));
  return { topics, course };
}

function paceOf(index: number): CpuPace {
  return PACES[index % PACES.length] ?? cpuPaceOf("normal");
}

// 試合やキーをたくさん回すので、PCが一時的に遅いと 5秒の決まりの時間を超えることがある（2026-12-20 に、
// 答えは正しいまま時間切れだけで落ちた）。中身は変えず、このまとまりだけ時間の上限を延ばす
describe("1試合を通した CPU の進み方（本物のお題・小数の時刻）", { timeout: HEAVY_TEST_TIMEOUT_MS }, () => {
  it("どの試合も10語で、CPU の道筋の最後は試合全体のかなの数", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const { topics, course } = matchOf(seed);
      expect(topics).toHaveLength(MATCH_WORDS);
      expect(course.strokes[course.strokes.length - 1]).toBe(course.totalKana);
      // 道筋は減らない（キーを打って、打ち切ったかなが減ることはない）
      for (let i = 1; i < course.strokes.length; i += 1) {
        expect(course.strokes[i] ?? 0).toBeGreaterThanOrEqual(course.strokes[i - 1] ?? 0);
      }
    }
  });

  it("小数の時刻で何回ひるんでも、タイムの遅れは 0 以上で、合計の上限（1.0秒）を超えない", () => {
    const random = seededRandom(20261111);
    for (let round = 0; round < 300; round += 1) {
      const { course } = matchOf(round);
      const pace = paceOf(round);
      const plain = cpuFinishMs(pace, course.strokes.length);
      // 0 からゴールの少し後までの間に、小数の時刻で 0〜20回、弱点を打つ
      const count = Math.floor(random() * 21);
      const starts = Array.from({ length: count }, () => random() * (plain + 1500));
      const stuns = stunIntervals(starts, STUN, CAP);
      const finish = cpuFinishMs(pace, course.strokes.length, stuns);
      expect(totalStunMs(stuns)).toBeLessThanOrEqual(CAP);
      expect(finish - plain).toBeGreaterThanOrEqual(0);
      expect(finish - plain).toBeLessThanOrEqual(CAP + 1e-6);
    }
  });

  it("ゴールの時刻の 1ミリ秒前はまだ打ち切っておらず、1ミリ秒後は打ち切っている", () => {
    const random = seededRandom(7);
    for (let round = 0; round < 300; round += 1) {
      const { course } = matchOf(round);
      const pace = paceOf(round);
      const plain = cpuFinishMs(pace, course.strokes.length);
      const count = Math.floor(random() * 21);
      const starts = Array.from({ length: count }, () => random() * (plain + 1500));
      const stuns = stunIntervals(starts, STUN, CAP);
      const finish = cpuFinishMs(pace, course.strokes.length, stuns);
      expect(cpuKanaAt(finish - 1, pace, course.strokes, stuns)).toBeLessThan(course.totalKana);
      expect(cpuKanaAt(finish + 1, pace, course.strokes, stuns)).toBe(course.totalKana);
    }
  });

  it("CPU の位置は、時間が進んで減ることがない（ひるんでいる間も戻らない）", () => {
    const random = seededRandom(99);
    for (let round = 0; round < 100; round += 1) {
      const { course } = matchOf(round);
      const pace = paceOf(round);
      const plain = cpuFinishMs(pace, course.strokes.length);
      const starts = Array.from({ length: 12 }, () => random() * plain);
      const stuns = stunIntervals(starts, STUN, CAP);
      let previous = 0;
      // 41.7ミリ秒ごと（きりの悪い間隔）に、ゴールの少し後まで見る
      for (let elapsed = 0; elapsed < plain + CAP + 300; elapsed += 41.7) {
        const kana = cpuKanaAt(elapsed, pace, course.strokes, stuns);
        expect(kana).toBeGreaterThanOrEqual(previous);
        previous = kana;
      }
      expect(previous).toBe(course.totalKana);
    }
  });

  it("ひるんでいる間は、CPU の位置が変わらない", () => {
    const random = seededRandom(123);
    for (let round = 0; round < 100; round += 1) {
      const { course } = matchOf(round);
      const pace = paceOf(round);
      const plain = cpuFinishMs(pace, course.strokes.length);
      const starts = Array.from({ length: 4 }, () => random() * plain);
      for (const stun of stunIntervals(starts, STUN, CAP)) {
        const stuns = stunIntervals(starts, STUN, CAP);
        // 止まり始めた直後と、止まり終わる直前で、同じ位置
        const atStart = cpuKanaAt(stun.startMs + 0.25, pace, course.strokes, stuns);
        const beforeEnd = cpuKanaAt(stun.endMs - 0.25, pace, course.strokes, stuns);
        expect(beforeEnd).toBe(atStart);
      }
    }
  });

  it("画面と同じ手順（次に動く時刻まで待つ → 位置を計算し直す）で、タイムの時刻までに最後まで進む", () => {
    const random = seededRandom(5);
    for (let round = 0; round < 100; round += 1) {
      const { course } = matchOf(round);
      const pace = paceOf(round);
      const plain = cpuFinishMs(pace, course.strokes.length);
      const starts = Array.from({ length: 8 }, () => random() * plain);
      const stuns = stunIntervals(starts, STUN, CAP);
      const finish = cpuFinishMs(pace, course.strokes.length, stuns);
      let elapsed = 0;
      let steps = 0;
      // かなの数より多く回ることはない（1回待つごとに、1かな以上進む）。念のための上限
      const limit = course.strokes.length * 2 + 10;
      for (; steps < limit; steps += 1) {
        const wait = cpuNextChangeMs(elapsed, pace, course.strokes, stuns);
        if (wait === null) {
          break;
        }
        // 待ちが 0 でも、本物の時計は少し進む。画面のタイマーと同じく、最低 1ミリ秒は進める
        elapsed += Math.max(1, wait);
      }
      expect(steps).toBeLessThan(limit);
      expect(cpuKanaAt(elapsed, pace, course.strokes, stuns)).toBe(course.totalKana);
      // 待ちは切り上げなので、打ち切りに気づくのはタイムの時刻から 2ミリ秒以内
      expect(elapsed).toBeGreaterThanOrEqual(finish - 1e-6);
      expect(elapsed).toBeLessThan(finish + 2);
    }
  });
});

/**
 * 画面（TypingBoard）と同じ決まりで、弱点を全部ミスなしで打ったときに CPU が止まる区間を作る。
 * 自分は CPU と同じ動き方（同じ反応時間・同じ速さ）で、画面に見せている打ち方を打つとする。
 * @param cap ひるみの合計の上限
 */
function stunsWhenAllWeakHit(match: Match, pace: CpuPace, weakKeys: readonly string[], cap: number) {
  const keyMs = 60_000 / (pace.wpm * 5);
  // 自分が k キー目（試合の最初から数えて、1 始まり）を押す時刻。CPU と同じ形で、小数になる
  const pressedAt = (key: number): number => pace.reactionMs + (key - 1) * keyMs;
  const hitTimes: number[] = [];
  let keysBefore = 0;
  for (const topic of match.topics) {
    const progress = shownStrokeProgress(topic.reading);
    const weak = weakKanaIndexes(topic.reading, weakKeys);
    for (const index of weak) {
      // そのかなを打ち終えるキー（打ち切ったかなの数が、初めてそのかなを超えるキー）
      const keyInWord = progress.findIndex((completed) => completed > index);
      if (keyInWord >= 0) {
        hitTimes.push(pressedAt(keysBefore + keyInWord + 1));
      }
    }
    keysBefore += progress.length;
  }
  hitTimes.sort((a, b) => a - b);
  // 画面と同じく、打つたびに「CPU がもう打ち切っていないか」を見てから、止まる区間を作り直す
  const starts: number[] = [];
  let stuns = stunIntervals(starts, STUN, cap);
  for (const hitAt of hitTimes) {
    if (cpuKanaAt(hitAt, pace, match.course.strokes, stuns) < match.course.totalKana) {
      starts.push(hitAt);
      stuns = stunIntervals(starts, STUN, cap);
    }
  }
  return { hits: hitTimes.length, stuns };
}

describe("弱点のひるみの上限（おぐこう確定 2026-11-07。本物のお題で守る）", { timeout: HEAVY_TEST_TIMEOUT_MS }, () => {
  // 苦手キーが e・k のようなよく出るキーだと、かなの約3割が弱点になる（2026-11-07 の試遊）
  const WEAK_KEYS = ["e", "k"] as const;
  const NORMAL = cpuPaceOf("normal");

  it("苦手キーが E・K の試合は、ほとんどで弱点が上限より多い（上限が要る前提が、お題を変えても崩れていないか）", () => {
    const hits = Array.from({ length: 30 }, (_, seed) => stunsWhenAllWeakHit(matchOf(seed, WEAK_KEYS), NORMAL, WEAK_KEYS, CAP).hits);
    // 上限 1.0秒 ÷ 1回 0.2秒 = 5回。お題を300個に増やしてからは、弱点の少ない試合もたまに混ざる
    expect(hits.filter((count) => count > CAP / STUN).length).toBeGreaterThanOrEqual(24);
  });

  it("上限が無いと、同じ速さの CPU が 1.0秒より長く止まる試合がある（上限を入れた理由）", () => {
    let longest = 0;
    for (let seed = 0; seed < 30; seed += 1) {
      const match = matchOf(seed, WEAK_KEYS);
      const { stuns } = stunsWhenAllWeakHit(match, NORMAL, WEAK_KEYS, Number.POSITIVE_INFINITY);
      const delay =
        cpuFinishMs(NORMAL, match.course.strokes.length, stuns) - cpuFinishMs(NORMAL, match.course.strokes.length);
      longest = Math.max(longest, delay);
    }
    expect(longest).toBeGreaterThan(CAP);
  });

  it("上限があると、弱点を全部ミスなしで打っても、CPU の遅れはどの試合・どの速さでも 1.0秒まで", () => {
    for (let seed = 0; seed < 30; seed += 1) {
      const match = matchOf(seed, WEAK_KEYS);
      for (const pace of PACES) {
        const { stuns } = stunsWhenAllWeakHit(match, pace, WEAK_KEYS, CAP);
        const plain = cpuFinishMs(pace, match.course.strokes.length);
        const delay = cpuFinishMs(pace, match.course.strokes.length, stuns) - plain;
        expect(totalStunMs(stuns)).toBeLessThanOrEqual(CAP);
        expect(delay).toBeGreaterThanOrEqual(0);
        expect(delay).toBeLessThanOrEqual(CAP + 1e-6);
      }
    }
  });

  it("弱点が上限より多い試合では、ひるみの合計がちょうど上限になる（◆ が ◇ に変わる条件）", () => {
    for (let seed = 0; seed < 30; seed += 1) {
      const { hits, stuns } = stunsWhenAllWeakHit(matchOf(seed, WEAK_KEYS), NORMAL, WEAK_KEYS, CAP);
      if (hits <= CAP / STUN) {
        continue;
      }
      // 自分の打つ時刻は小数（1キー 266.66…ミリ秒）。それでも合計は 1000 ちょうど
      expect(totalStunMs(stuns), `試合 ${seed}`).toBe(CAP);
    }
  });

  it("苦手キーが無ければ、CPU は一度も止まらない", () => {
    const match = matchOf(0);
    const { hits, stuns } = stunsWhenAllWeakHit(match, NORMAL, [], CAP);
    expect(hits).toBe(0);
    expect(stuns).toEqual([]);
  });
});
