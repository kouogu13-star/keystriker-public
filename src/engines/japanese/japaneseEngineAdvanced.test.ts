// 「ん」「っ」「拗音」など、次の文字を見ないと決まらない打ち方のテスト。

import { describe, expect, it } from "vitest";
import { JapaneseEngine } from "./japaneseEngine";

interface TypeResult {
  /** すべてのキーが受け付けられたか */
  readonly allAccepted: boolean;
  /** 打ち切ったか */
  readonly finished: boolean;
}

/** 読みを打ち始め、キーを順に押す。受け付けられなかったキーがあれば、そこで止める */
function typeReading(reading: string, keys: string): TypeResult {
  const engine = new JapaneseEngine();
  engine.start(reading, reading);
  for (const key of Array.from(keys)) {
    if (!engine.handleKey(key).isCorrect) {
      return { allAccepted: false, finished: engine.isFinished() };
    }
  }
  return { allAccepted: true, finished: engine.isFinished() };
}

/** この打ち方で、最後まで打ち切れる */
function finishes(reading: string, keys: string): boolean {
  const result = typeReading(reading, keys);
  return result.allAccepted && result.finished;
}

/** この打ち方は、途中で（または最後に）受け付けられなくなる */
function rejects(reading: string, keys: string): boolean {
  return !typeReading(reading, keys).allAccepted;
}

/** 基本の打ち方どおりに打てば、peekExpectedKey() が毎回押すべきキーと一致し、最後に打ち切れる */
function expectPrimaryPath(reading: string, primary: string): void {
  const engine = new JapaneseEngine();
  engine.start(reading, reading);
  for (const key of Array.from(primary)) {
    expect(engine.peekExpectedKey(), `${reading}: ${primary} の ${key} の手前`).toBe(key);
    expect(engine.handleKey(key).isCorrect, `${reading}: ${primary} の ${key}`).toBe(true);
  }
  expect(engine.isFinished(), `${reading}: ${primary}`).toBe(true);
  expect(engine.peekExpectedKey()).toBeNull();
}

describe("「ん」", () => {
  it("次が子音で始まるなら、n 1回でも nn でも打てる（かんこ）", () => {
    expect(finishes("かんこ", "kanko")).toBe(true);
    expect(finishes("かんこ", "kannko")).toBe(true);
    expect(finishes("かんこ", "kaxnko")).toBe(true);
  });

  it("n の直後に別の子音を打てば、n 1回で「ん」を打ったことになる", () => {
    const engine = new JapaneseEngine();
    engine.start("かんこ", "かんこ");
    typeKeys(engine, "kan");
    expect(engine.peekExpectedKey()).toBe("k");
    expect(engine.handleKey("k").isCorrect).toBe(true);
    expect(engine.getProgress().completedKana).toBe(2);
  });

  it("n の直後に、もう一度 n を打てば、nn で「ん」を打ったことになる", () => {
    const engine = new JapaneseEngine();
    engine.start("かんこ", "かんこ");
    typeKeys(engine, "kan");
    expect(engine.handleKey("n").isCorrect).toBe(true);
    // 「ん」を打ち終えたので、次は「こ」の k
    expect(engine.peekExpectedKey()).toBe("k");
    expect(engine.getProgress().completedKana).toBe(2);
  });

  it("進み具合: n 1回で打てる位置では、n を打った時点で「ん」を打ち終えた扱い", () => {
    const engine = new JapaneseEngine();
    engine.start("かんこ", "かんこ");
    typeKeys(engine, "kan");
    expect(engine.getProgress()).toEqual({ completedKana: 2, totalKana: 3, typedInCurrentKana: "" });
    // 続けて n を打って nn にしても、進み具合は戻らない
    engine.handleKey("n");
    expect(engine.getProgress()).toEqual({ completedKana: 2, totalKana: 3, typedInCurrentKana: "" });
  });

  it("進み具合: 末尾の「ん」は、nn が揃うまで打ち終えた扱いにならない", () => {
    const engine = new JapaneseEngine();
    engine.start("あん", "あん");
    typeKeys(engine, "an");
    expect(engine.getProgress()).toEqual({ completedKana: 1, totalKana: 2, typedInCurrentKana: "n" });
    expect(engine.peekExpectedKey()).toBe("n");
  });

  it("末尾の「ん」は nn が必要。n だけでは打ち切れない", () => {
    expect(finishes("あん", "ann")).toBe(true);
    expect(finishes("あん", "axn")).toBe(true);
    expect(typeReading("あん", "an")).toEqual({ allAccepted: true, finished: false });
  });

  it("母音の前の「ん」は nn が必要（んあ は nna）", () => {
    expect(finishes("んあ", "nna")).toBe(true);
    expect(rejects("んあ", "na")).toBe(true);
  });

  it("な行の前の「ん」は nn が必要（なんな は nannna）", () => {
    expect(finishes("なんな", "nannna")).toBe(true);
    // nanna だと、最後の a が「な」の n と合わない
    expect(rejects("なんな", "nanna")).toBe(true);
  });

  it("や行の前の「ん」は nn が必要（ny は「にゃ」になるため）", () => {
    expect(finishes("ほんや", "honnya")).toBe(true);
    expect(rejects("ほんや", "honya")).toBe(true);
  });

  it("拗音の前の「ん」は、n 1回でも打てる（かんきゃ）", () => {
    expect(finishes("かんきゃ", "kankya")).toBe(true);
    expect(finishes("かんきゃ", "kannkya")).toBe(true);
  });

  it("「ん」が続くとき（んん）は、nnnn が必要", () => {
    expect(finishes("んん", "nnnn")).toBe(true);
    // nnn のあとに n 以外（x）は続けられない
    expect(rejects("んん", "nnnx")).toBe(true);
    // 2つ目の「ん」を、n 1回で打ち切ることはできない（末尾なので）
    expect(typeReading("んん", "nnn")).toEqual({ allAccepted: true, finished: false });
  });

  it("「っ」の前の「ん」は nn が必要（んっか は nnkka）", () => {
    expect(finishes("かんっか", "kannkka")).toBe(true);
    expect(rejects("かんっか", "cankka")).toBe(true);
    expect(rejects("かんっか", "kankka")).toBe(true);
  });

  it("長音の前の「ん」は nn が必要（んー は nn-）", () => {
    expect(finishes("んー", "nn-")).toBe(true);
    expect(rejects("んー", "n-")).toBe(true);
  });

  it("基本の打ち方（n 1回）で打つ間、次に押すべきキーが一致する", () => {
    expectPrimaryPath("しんぶん", "sinbunn");
    expectPrimaryPath("べんきょう", "benkyou");
  });
});

describe("「っ」", () => {
  it("次の子音を重ねて打てる（かった は katta）", () => {
    expect(finishes("かった", "katta")).toBe(true);
    expect(finishes("きって", "kitte")).toBe(true);
    expect(finishes("がっこう", "gakkou")).toBe(true);
  });

  it("単独の打ち方でも打てる（xtu / ltu / xtsu / ltsu）", () => {
    for (const small of ["xtu", "ltu", "xtsu", "ltsu"]) {
      expect(finishes("かった", `ka${small}ta`), small).toBe(true);
    }
  });

  it("し・ち の前は、候補ごとに重ねられる（zassi / zasshi、matti / macchi / matchi）", () => {
    expect(finishes("ざっし", "zassi")).toBe(true);
    expect(finishes("ざっし", "zasshi")).toBe(true);
    expect(finishes("まっち", "matti")).toBe(true);
    expect(finishes("まっち", "macchi")).toBe(true);
    expect(finishes("まっち", "matchi")).toBe(true);
  });

  it("拗音の前でも重ねられる（まっちゃ は mattya / maccha / matcha）", () => {
    expect(finishes("まっちゃ", "mattya")).toBe(true);
    expect(finishes("まっちゃ", "maccha")).toBe(true);
    expect(finishes("まっちゃ", "matcha")).toBe(true);
    expect(finishes("まっちゃ", "maccya")).toBe(true);
  });

  it("重ねる文字は、次の打ち方の頭と同じでなければならない", () => {
    // かった を katuta と打つと、「かつた」になってしまう
    expect(rejects("かった", "katuta")).toBe(true);
    // c で重ねたあとに ti は打てない（cti は存在しない）
    expect(rejects("まっち", "macti")).toBe(true);
    // k で重ねたら、次は k で始まる
    expect(rejects("かっか", "kasa")).toBe(true);
  });

  it("末尾の「っ」は、単独の打ち方だけ（あっ は axtu）", () => {
    expect(finishes("あっ", "axtu")).toBe(true);
    expect(finishes("あっ", "altu")).toBe(true);
    expect(rejects("あっ", "at")).toBe(true);
  });

  it("母音・な行・「ん」の前は、重ねられない", () => {
    expect(finishes("っあ", "xtua")).toBe(true);
    expect(rejects("っあ", "aa")).toBe(true);
    expect(finishes("あっな", "axtuna")).toBe(true);
    expect(rejects("あっな", "anna")).toBe(true);
  });

  it("重ねたあとの進み具合: 重ねた文字で「っ」は打ち切りになる", () => {
    const engine = new JapaneseEngine();
    engine.start("かった", "かった");
    typeKeys(engine, "kat");
    expect(engine.getProgress()).toEqual({ completedKana: 2, totalKana: 3, typedInCurrentKana: "" });
    expect(engine.peekExpectedKey()).toBe("t");
  });

  it("基本の打ち方は、重ね打ち", () => {
    expectPrimaryPath("かった", "katta");
    expectPrimaryPath("ちょっと", "tyotto");
    expectPrimaryPath("ざっし", "zassi");
  });
});

describe("拗音", () => {
  it("きゃ は kya / kixya / kilya", () => {
    expect(finishes("きゃ", "kya")).toBe(true);
    expect(finishes("きゃ", "kixya")).toBe(true);
    expect(finishes("きゃ", "kilya")).toBe(true);
  });

  it("きゃ を kiya と打つと「きや」になるので、受け付けない", () => {
    expect(rejects("きゃ", "kiya")).toBe(true);
  });

  it("しゃ・ちゃ・じゃ は、複数の打ち方がある", () => {
    for (const keys of ["sya", "sha", "sixya", "shixya"]) {
      expect(finishes("しゃ", keys), keys).toBe(true);
    }
    for (const keys of ["tya", "cha", "cya", "tixya", "chixya"]) {
      expect(finishes("ちゃ", keys), keys).toBe(true);
    }
    for (const keys of ["zya", "ja", "jya", "zixya", "jilya"]) {
      expect(finishes("じゃ", keys), keys).toBe(true);
    }
  });

  it("拗音の途中の状態が正しく進む（きゃく）", () => {
    const engine = new JapaneseEngine();
    engine.start("きゃく", "きゃく");
    expect(engine.getProgress()).toEqual({ completedKana: 0, totalKana: 3, typedInCurrentKana: "" });
    engine.handleKey("k");
    engine.handleKey("y");
    expect(engine.getProgress()).toEqual({ completedKana: 0, totalKana: 3, typedInCurrentKana: "ky" });
    engine.handleKey("a");
    expect(engine.getProgress()).toEqual({ completedKana: 2, totalKana: 3, typedInCurrentKana: "" });
    expect(engine.peekExpectedKey()).toBe("k");
    typeKeys(engine, "ku");
    expect(engine.isFinished()).toBe(true);
  });

  it("ふぁ・てぃ・でぃ などの外来語の組", () => {
    expect(finishes("ふぁ", "fa")).toBe(true);
    expect(finishes("ふぁ", "huxa")).toBe(true);
    expect(finishes("てぃ", "thi")).toBe(true);
    expect(finishes("でぃ", "dhi")).toBe(true);
    expect(finishes("しぇ", "she")).toBe(true);
    expect(finishes("うぃ", "wi")).toBe(true);
  });

  it("基本の打ち方で、次に押すべきキーが一致する", () => {
    expectPrimaryPath("きゃく", "kyaku");
    expectPrimaryPath("ぎゅうにゅう", "gyuunyuu");
    expectPrimaryPath("ふぁいる", "fairu");
  });
});

describe("小書き文字・長音・句読点", () => {
  it("小書き文字を単独で打てる（xa / la / xya）", () => {
    expect(finishes("ぁ", "xa")).toBe(true);
    expect(finishes("ぁ", "la")).toBe(true);
    expect(finishes("ゃ", "xya")).toBe(true);
  });

  it("長音 ー は -、読点は ,、句点は .", () => {
    expect(finishes("ー", "-")).toBe(true);
    expect(finishes("、", ",")).toBe(true);
    expect(finishes("。", ".")).toBe(true);
    expectPrimaryPath("らーめん", "ra-menn");
  });
});

describe("まとまった文", () => {
  it("きょうは、がっこうでべんきょうした。", () => {
    expectPrimaryPath("きょうは、がっこうでべんきょうした。", "kyouha,gakkoudebenkyousita.");
  });

  it("しんぶんをよんでいる（n 1回が続く）", () => {
    expectPrimaryPath("しんぶんをよんでいる", "sinbunwoyondeiru");
  });

  it("文の途中でミスしても、打ち直せば最後まで打ち切れる", () => {
    const engine = new JapaneseEngine();
    engine.start("がっこうへいく", "がっこうへいく");
    // g a k k o u h e i k u。途中に間違いキー（z, q）を挟む
    const keys = ["g", "a", "z", "k", "k", "q", "o", "u", "h", "e", "i", "k", "u"];
    const accepted = keys.map((key) => engine.handleKey(key).isCorrect);
    expect(accepted).toEqual([true, true, false, true, true, false, true, true, true, true, true, true, true]);
    expect(engine.isFinished()).toBe(true);
  });
});

describe("ミスのとき、状態を壊さない", () => {
  it("曖昧な途中（かんこ で n まで）でミスしても、両方の打ち方が生きている", () => {
    const engine = new JapaneseEngine();
    engine.start("かんこ", "かんこ");
    typeKeys(engine, "kan");
    expect(engine.handleKey("z").isCorrect).toBe(false);
    // k でも n でも続けられる
    const second = new JapaneseEngine();
    second.start("かんこ", "かんこ");
    typeKeys(second, "kan");
    second.handleKey("z");
    expect(second.handleKey("n").isCorrect).toBe(true);
    expect(engine.handleKey("k").isCorrect).toBe(true);
  });

  it("start() し直すと、曖昧な状態も消える", () => {
    const engine = new JapaneseEngine();
    engine.start("かんこ", "かんこ");
    typeKeys(engine, "kan");
    engine.start("あ", "あ");
    expect(engine.peekExpectedKey()).toBe("a");
    expect(engine.getProgress()).toEqual({ completedKana: 0, totalKana: 1, typedInCurrentKana: "" });
  });
});

/** 文字列を1キーずつ打つ（結果は使わない場面用） */
function typeKeys(engine: JapaneseEngine, keys: string): void {
  for (const key of Array.from(keys)) {
    engine.handleKey(key);
  }
}
