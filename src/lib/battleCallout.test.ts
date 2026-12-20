import { describe, expect, it } from "vitest";
import { battleCallout, battleCalloutQueue, type BattleCalloutInput } from "./battleCallout";

const base: BattleCalloutInput = {
  attack: null,
  guardBlocked: false,
  rushApplied: false,
  nextWord: null,
  guardWord: 5,
  guardPending: true,
};

describe("battleCallout", () => {
  it("何も起きていなければ出さない", () => {
    expect(battleCallout(base)).toBeNull();
  });

  it("コンボ攻撃が効いたら attackHit、効かなかったら attackNoEffect", () => {
    expect(battleCallout({ ...base, attack: "hit" })).toBe("attackHit");
    expect(battleCallout({ ...base, attack: "capped" })).toBe("attackNoEffect");
    expect(battleCallout({ ...base, attack: "cpuFinished" })).toBe("attackNoEffect");
  });

  it("ガードの語の1つ前に入ったら予告、ガードの語に入ったら guardStart", () => {
    expect(battleCallout({ ...base, nextWord: 4 })).toBe("guardWarning");
    expect(battleCallout({ ...base, nextWord: 5 })).toBe("guardStart");
    expect(battleCallout({ ...base, nextWord: 3 })).toBeNull();
    expect(battleCallout({ ...base, nextWord: 6 })).toBeNull();
  });

  it("ガードが決まった後や、加速攻撃の無い試合では、予告も guardStart も出さない", () => {
    expect(battleCallout({ ...base, nextWord: 4, guardPending: false })).toBeNull();
    expect(battleCallout({ ...base, nextWord: 4, guardWord: null })).toBeNull();
  });

  it("同じキーで2つ起きたら、加速 > ガード成功 > コンボ攻撃 > 語に入った、の順で1つだけ", () => {
    expect(battleCallout({ ...base, rushApplied: true, attack: "hit" })).toBe("rush");
    expect(battleCallout({ ...base, guardBlocked: true, attack: "hit", nextWord: 6, guardPending: false })).toBe("guardBlocked");
    expect(battleCallout({ ...base, attack: "hit", nextWord: 4 })).toBe("attackHit");
  });

  it("ガードに失敗しても CPU が加速しなかったら（もうゴールしていたら）、加速の知らせは出さない", () => {
    expect(battleCallout({ ...base, rushApplied: false, guardPending: false })).toBeNull();
  });
});

describe("battleCalloutQueue", () => {
  it("何も起きていなければ空", () => {
    expect(battleCalloutQueue(base)).toEqual([]);
  });

  it("1つだけ起きたら、その1つ", () => {
    expect(battleCalloutQueue({ ...base, attack: "hit" })).toEqual(["attackHit"]);
    expect(battleCalloutQueue({ ...base, nextWord: 5 })).toEqual(["guardStart"]);
  });

  it("コンボ攻撃とガードの語への出入りが重なったら、攻撃の後にガードの知らせを続ける", () => {
    expect(battleCalloutQueue({ ...base, attack: "hit", nextWord: 5 })).toEqual(["attackHit", "guardStart"]);
    expect(battleCalloutQueue({ ...base, attack: "capped", nextWord: 4 })).toEqual(["attackNoEffect", "guardWarning"]);
  });

  it("ガード成功とコンボ攻撃が重なったら、ガード成功の後に攻撃を続ける", () => {
    expect(battleCalloutQueue({ ...base, guardBlocked: true, attack: "hit", nextWord: 6, guardPending: false })).toEqual([
      "guardBlocked",
      "attackHit",
    ]);
  });

  it("ガードが決まった後は、ガードの知らせを続けない", () => {
    expect(battleCalloutQueue({ ...base, guardBlocked: true, nextWord: 6, guardPending: false })).toEqual(["guardBlocked"]);
  });
});
