import { describe, expect, it } from "vitest";
import { addMs, elapsedMsBetween, fromEventTime } from "./raceClock";

describe("elapsedMsBetween", () => {
  it("2つの時刻の差（ミリ秒）", () => {
    expect(elapsedMsBetween(fromEventTime(1000), fromEventTime(4240))).toBe(3240);
  });

  it("後の時刻の方が前なら 0（マイナスにしない）", () => {
    expect(elapsedMsBetween(fromEventTime(5000), fromEventTime(4000))).toBe(0);
  });

  it("Date.now() の値を、そのまま渡すと型エラーになる（時計を混ぜない）", () => {
    // 下の @ts-expect-error は「次の行は型エラーになるはず」という印。
    // もし型エラーにならなくなったら（PerfMs の印が外れたら）、npm run typecheck が落ちて気づける
    // @ts-expect-error Date.now() は PerfMs ではない
    const mixed = elapsedMsBetween(Date.now(), fromEventTime(0));
    expect(typeof mixed).toBe("number");
  });
});

describe("addMs", () => {
  it("時刻にミリ秒を足す", () => {
    expect(addMs(fromEventTime(1000), 3000)).toBe(4000);
  });
});
