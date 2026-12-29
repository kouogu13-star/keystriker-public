import { describe, expect, it } from "vitest";
import { getMessages } from "./messages";
import { fromEventTime } from "./raceClock";
import { raceResult } from "./raceResult";
import {
  buildGrowthRow,
  buildGrowthSkipNote,
  buildJourneyNotes,
  buildRaceSummary,
  buildRankRow,
  buildResultRows,
  buildWeakHitsRow,
} from "./resultView";
import type { SessionStats } from "./stats";

const m = getMessages("ja");

/** 行を「項目名: 値」の文字にして、テストを読みやすくする */
function rowsText(stats: SessionStats): string[] {
  return buildResultRows(stats, m).map((row) => `${row.label}: ${row.value}`);
}

describe("buildResultRows", () => {
  it("タイム・反応・WPM・正確率・ミス数を、小数1桁と単位つきで並べる", () => {
    const stats: SessionStats = {
      elapsedMs: 12_345,
      reactionMs: 437,
      totalKeys: 40,
      correctKeys: 38,
      missKeys: 2,
      accuracy: 0.95,
      wpm: 36.937,
    };
    expect(rowsText(stats)).toEqual([
      "タイム: 12.3 秒",
      "反応: 0.4 秒",
      "WPM: 36.9",
      "正確率: 95.0%",
      "ミス数: 2 回",
    ]);
  });

  it("0秒のときは、WPM を「—」にする（単位も付けない）", () => {
    const stats: SessionStats = {
      elapsedMs: 0,
      reactionMs: 0,
      totalKeys: 1,
      correctKeys: 1,
      missKeys: 0,
      accuracy: 1,
      wpm: null,
    };
    expect(rowsText(stats)).toEqual([
      "タイム: 0.0 秒",
      "反応: 0.0 秒",
      "WPM: —",
      "正確率: 100.0%",
      "ミス数: 0 回",
    ]);
  });

  it("反応時間も、タイムと同じ 0.1秒単位の四捨五入（0.45秒 → 0.5）", () => {
    const stats: SessionStats = {
      elapsedMs: 3000,
      reactionMs: 450,
      totalKeys: 10,
      correctKeys: 10,
      missKeys: 0,
      accuracy: 1,
      wpm: 40,
    };
    expect(buildResultRows(stats, m).find((row) => row.id === "reaction")?.value).toBe("0.5 秒");
  });

  it("正確率が出せないときは「—」で、「—%」にはしない", () => {
    const stats: SessionStats = {
      elapsedMs: 0,
      reactionMs: 0,
      totalKeys: 0,
      correctKeys: 0,
      missKeys: 0,
      accuracy: null,
      wpm: null,
    };
    const accuracyRow = buildResultRows(stats, m).find((row) => row.id === "accuracy");
    expect(accuracyRow?.value).toBe("—");
  });
});

describe("buildRaceSummary", () => {
  /** 自分のタイムが playerMs、CPU のタイムが cpuMs の勝負の欄を作る */
  function summary(playerMs: number, cpuMs: number) {
    return buildRaceSummary(raceResult(fromEventTime(0), fromEventTime(playerMs), cpuMs), m);
  }

  it("2つのタイムと差は、画面の数字どうしで合う（4.24秒 / 3.46秒 → 4.2 / 3.5 / 0.7）", () => {
    const result = summary(4240, 3460);
    expect(result.rows.map((row) => `${row.label}: ${row.value}`)).toEqual([
      "あなた: 4.2 秒",
      "CPU: 3.5 秒",
      "差: 0.7 秒",
    ]);
    expect(result.message).toBe("惜しい！ あと 0.7 秒。もう一度で追いつこう");
  });

  it("差が2秒以上の負けは、打ち切れたことを前向きに伝える（5.3秒 / 3.3秒）", () => {
    expect(summary(5300, 3300).message).toBe("最後まで打ち切れたね！ CPU との差は 2.0 秒。少しずつ縮めていこう");
  });

  it("勝ち・同着の文", () => {
    expect(summary(3000, 3470).message).toBe("勝ち！ CPU より 0.5 秒速かった");
    expect(summary(4240, 4190).message).toBe("同着！ いい勝負");
  });

  it("結果の欄のタイムも、勝負の欄と同じ丸め方で出る", () => {
    const stats: SessionStats = {
      elapsedMs: 3450,
      reactionMs: 400,
      totalKeys: 10,
      correctKeys: 10,
      missKeys: 0,
      accuracy: 1,
      wpm: 34.8,
    };
    const timeRow = buildResultRows(stats, m).find((row) => row.id === "time");
    const playerRow = summary(3450, 1000).rows.find((row) => row.id === "player");
    expect(timeRow?.value).toBe("3.5 秒");
    expect(playerRow?.value).toBe("3.5 秒");
  });
});

describe("buildGrowthRow", () => {
  function text(row: { readonly label: string; readonly value: string }): string {
    return `${row.label}: ${row.value}`;
  }

  // skipped（この回を数えなかった理由）は、最後のテスト以外では null（数えた回）
  const counted = { skipped: null } as const;

  it("強くなったら「38 → 40 WPM（+2）」", () => {
    const row = buildGrowthRow(
      {
        before: { ready: true, wpm: 38, reactionMs: 500 },
        after: { ready: true, wpm: 40, reactionMs: 500 },
        ...counted,
      },
      m,
    );
    expect(text(row)).toBe("成長する CPU: 38 → 40 WPM（+2）");
  });

  it("下がったら差を出さず「いま」の速さだけ、変わらなければ「±0」", () => {
    const before = { ready: true, wpm: 40, reactionMs: 500 } as const;
    expect(buildGrowthRow({ before, after: { ready: true, wpm: 39, reactionMs: 500 }, ...counted }, m).value).toBe(
      "いま 39 WPM",
    );
    expect(buildGrowthRow({ before, after: { ready: true, wpm: 40, reactionMs: 400 }, ...counted }, m).value).toBe(
      "40 → 40 WPM（±0）",
    );
  });

  it("この回で初めて作れたら「40 WPM（ここから成長）」", () => {
    const row = buildGrowthRow(
      { before: { ready: false, remaining: 1 }, after: { ready: true, wpm: 40, reactionMs: 500 }, ...counted },
      m,
    );
    expect(row.value).toBe("40 WPM（ここから成長）");
  });

  it("まだ作れないときは「あと N 回」", () => {
    const row = buildGrowthRow(
      { before: { ready: false, remaining: 3 }, after: { ready: false, remaining: 2 }, ...counted },
      m,
    );
    expect(row.value).toBe("あと 2 回で強さが決まる");
  });

  it("数えなかった回でも、行の値には理由を混ぜない（理由は buildGrowthSkipNote の別の一文）", () => {
    const row = buildGrowthRow(
      { before: { ready: false, remaining: 3 }, after: { ready: false, remaining: 3 }, skipped: "slowStart" },
      m,
    );
    expect(row.value).toBe("あと 3 回で強さが決まる");
  });
});

describe("buildGrowthSkipNote", () => {
  const ready = { ready: true, wpm: 40, reactionMs: 500 } as const;

  it("数えた回は null（何も出さない）", () => {
    expect(buildGrowthSkipNote({ before: ready, after: ready, skipped: null }, false, m)).toBeNull();
  });

  it("打ち始めが遅くて数えなかった回は、秒数入りで理由を出す（責める言い方にしない）", () => {
    expect(buildGrowthSkipNote({ before: ready, after: ready, skipped: "slowStart" }, false, m)).toBe(
      "スタートから 3 秒たってから打ち始めた試合は、成長する CPU に数えないよ。次は合図ですぐ打ってみよう",
    );
  });

  it("打つ速さが測れずに数えなかった回も、理由を出す", () => {
    expect(buildGrowthSkipNote({ before: ready, after: ready, skipped: "noWpm" }, false, m)).toBe(
      "打つ速さが測れなかったので、今回は成長する CPU に数えていないよ",
    );
  });

  it("記録を保存できなかったときは、数えなかった回でも出さない（保存できない注意の方を出すため）", () => {
    expect(buildGrowthSkipNote({ before: ready, after: ready, skipped: "slowStart" }, true, m)).toBeNull();
  });

  it("保存を待っている間（growth がまだ無い）も出さない", () => {
    expect(buildGrowthSkipNote(null, false, m)).toBeNull();
  });
});

describe("buildWeakHitsRow", () => {
  it("弱点ヒットの回数を「N 回」で出し、実際に CPU が止まった時間を並べる", () => {
    const row = buildWeakHitsRow(3, 600, m);
    expect(`${row.label}: ${row.value}`).toBe("弱点ヒット: 3 回（ひるみ 0.6 秒）");
  });

  it("上限に届いた後の回も数えるので、回数が多くても時間は上限まで（14回でも 1.0 秒）", () => {
    expect(buildWeakHitsRow(14, 1000, m).value).toBe("14 回（ひるみ 1.0 秒）");
  });

  it("0回も「0 回（ひるみ 0.0 秒）」と出す（印が出ていた回は、打てなくても行を出す）", () => {
    expect(buildWeakHitsRow(0, 0, m).value).toBe("0 回（ひるみ 0.0 秒）");
  });
});

describe("buildRankRow（段位）", () => {
  const ready = { ready: true, wpm: 40, reactionMs: 400 } as const;
  const change = (before: number | null, after: number | null) => ({ before: ready, after: ready, skipped: null, rank: { before, after } });
  const messages = getMessages("ja");

  it("上がった回だけ「昇格！」を付ける。初めて決まった回は付けない", () => {
    expect(buildRankRow(change(30, 40), messages)?.value).toBe("昇格！ 40 WPM 級");
    expect(buildRankRow(change(40, 40), messages)?.value).toBe("40 WPM 級");
    expect(buildRankRow(change(null, 40), messages)?.value).toBe("40 WPM 級");
  });

  it("まだ決まっていなければ出さない", () => {
    expect(buildRankRow(change(null, null), messages)).toBeNull();
  });
});

describe("buildJourneyNotes（CPU が育った道のりと、次の条件）", () => {
  it("育っていれば両方、育っていなければ次の条件だけ", () => {
    const messages = getMessages();
    expect(buildJourneyNotes({ firstWpm: 41, targetWpm: 45, matchesToGrow: 2 }, messages)).toEqual({
      soFar: "出会ったときは 41 WPM。ここまで +3 育った",
      next: "あと 2 回、45 WPM 以上で打つと CPU が育つ",
    });
    expect(buildJourneyNotes({ firstWpm: 41, targetWpm: 40, matchesToGrow: 1 }, messages)?.soFar).toBeNull();
    expect(buildJourneyNotes(null, messages)).toBeNull();
  });
});
