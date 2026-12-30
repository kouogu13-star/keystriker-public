import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import {
  appliedWeakStunMs,
  appliedWeakStuns,
  attackResult,
  BATTLE_STUN_TOTAL_CAP_MS,
  BATTLE_WEAK_STUN_TOTAL_CAP_MS,
  battleStep,
  battleTimeEffect,
  COMBO_ATTACK_STUN_MS,
  COMBO_MISSES_ALLOWED,
  CPU_RUSH_MS,
  CPU_RUSH_RATE,
  cpuRushFrom,
  GUARD_MISSES_ALLOWED,
  guardPhase,
  guardView,
  matchStuns,
  pickGuardWord,
  startBattle,
  stunCapMs,
  summarizeBattle,
  weakPointsSpent,
  weakStunCapMs,
  weakStunTotalMs,
  wordsToNextAttack,
  type BattleKey,
  type BattleState,
} from "./battleRace";
import { cpuFinishMs, stunIntervals, totalStunMs, type RushInterval, type StunInterval } from "./cpuRival";
import { cpuPaceOf, WEAK_POINT_STUN_MS, WEAK_POINT_STUN_TOTAL_CAP_MS } from "./cpuSpeed";

/** 1語を、ミスなしで keys 打で打ち切る */
function cleanWord(state: BattleState, wordIndex: number, keys = 3): { state: BattleState; attack: boolean; blocked: boolean } {
  let current = state;
  let attack = false;
  let blocked = false;
  for (let index = 0; index < keys; index += 1) {
    const step = battleStep(current, { wordIndex, isCorrect: true, wordFinished: index === keys - 1 });
    current = step.state;
    attack ||= step.attack;
    blocked ||= step.guardBlocked;
  }
  return { state: current, attack, blocked };
}

const MISS = (wordIndex: number): BattleKey => ({ wordIndex, isCorrect: false, wordFinished: false });
const FINISH = (wordIndex: number): BattleKey => ({ wordIndex, isCorrect: true, wordFinished: true });

describe("pickGuardWord", () => {
  it("10語の試合では、4〜7語目（0 始まりで 3〜6）から選ぶ", () => {
    expect(pickGuardWord(10, () => 0)).toBe(3);
    expect(pickGuardWord(10, () => 0.26)).toBe(4);
    expect(pickGuardWord(10, () => 0.5)).toBe(5);
    expect(pickGuardWord(10, () => 0.999999)).toBe(6);
  });

  it("範囲の外の数や数でない値が来ても、選べる語の中に収める", () => {
    expect(pickGuardWord(10, () => 1)).toBe(6);
    expect(pickGuardWord(10, () => -3)).toBe(3);
    expect(pickGuardWord(10, () => Number.NaN)).toBe(3);
  });

  it("予告を出す前の語が取れない短い試合では、加速攻撃なし（null）", () => {
    expect(pickGuardWord(3, () => 0.5)).toBeNull();
    expect(pickGuardWord(1, () => 0.5)).toBeNull();
    expect(pickGuardWord(0, () => 0.5)).toBeNull();
  });

  it("語の数が少なければ、最後の語までに収める", () => {
    // 5語なら 0 始まりで 3〜4
    expect(pickGuardWord(5, () => 0.999)).toBe(4);
  });
});

describe("battleStep のコンボ攻撃", () => {
  it("ミスなしの語が3つ続くと、3語目を打ち切ったキーでコンボ攻撃が出る", () => {
    let state = startBattle(null);
    const first = cleanWord(state, 0);
    const second = cleanWord(first.state, 1);
    const third = cleanWord(second.state, 2);
    state = third.state;
    expect([first.attack, second.attack, third.attack]).toEqual([false, false, true]);
    expect(state.combo).toBe(3);
    expect(state.attacks).toBe(1);
  });

  it("6語目・9語目でも出る（二重には出ない）", () => {
    let state = startBattle(null);
    const attacks: boolean[] = [];
    for (let word = 0; word < 10; word += 1) {
      const result = cleanWord(state, word);
      state = result.state;
      attacks.push(result.attack);
    }
    expect(attacks.map((attack, index) => (attack ? index + 1 : null)).filter((word) => word !== null)).toEqual([3, 6, 9]);
    expect(state.attacks).toBe(3);
  });

  it(`1語のミスが ${COMBO_MISSES_ALLOWED} 回までなら、その語もコンボに数える`, () => {
    let state = cleanWord(cleanWord(startBattle(null), 0).state, 1).state;
    for (let miss = 0; miss < COMBO_MISSES_ALLOWED; miss += 1) {
      state = battleStep(state, MISS(2)).state;
    }
    expect(state.combo).toBe(2);
    expect(state.wordClean).toBe(true);
    expect(state.wordMisses).toBe(COMBO_MISSES_ALLOWED);
    const finished = battleStep(state, FINISH(2));
    expect(finished.attack).toBe(true);
    expect(finished.state.combo).toBe(3);
    // 次の語では、ミスの数え直し
    expect(finished.state.wordMisses).toBe(0);
  });

  it("ミスの数は語ごとに数え直す（別の語の1回ずつでは 0 に戻らない）", () => {
    let state = startBattle(null);
    for (let word = 0; word < 3; word += 1) {
      state = battleStep(state, MISS(word)).state;
      state = battleStep(state, FINISH(word)).state;
    }
    expect(state.combo).toBe(3);
    expect(state.attacks).toBe(1);
  });

  it("許す数を超えたミスの瞬間にコンボは 0 に戻り、その語はコンボに数えない", () => {
    let state = cleanWord(cleanWord(startBattle(null), 0).state, 1).state;
    expect(state.combo).toBe(2);
    for (let miss = 0; miss < COMBO_MISSES_ALLOWED; miss += 1) {
      state = battleStep(state, MISS(2)).state;
    }
    expect(state.combo).toBe(2);
    state = battleStep(state, MISS(2)).state;
    expect(state.combo).toBe(0);
    expect(state.wordClean).toBe(false);
    const finished = battleStep(state, FINISH(2));
    expect(finished.attack).toBe(false);
    expect(finished.state.combo).toBe(0);
    // 次の語は、まっさらな状態から数える
    expect(finished.state.wordClean).toBe(true);
    expect(cleanWord(finished.state, 3).state.combo).toBe(1);
  });

  it("wordStartCombo は語を打ち切ったときだけ変わる（語の途中のミスでコンボが 0 に戻っても動かない）", () => {
    let state = cleanWord(cleanWord(startBattle(null), 0).state, 1).state;
    expect(state.wordStartCombo).toBe(2);
    for (let miss = 0; miss <= COMBO_MISSES_ALLOWED; miss += 1) {
      state = battleStep(state, MISS(2)).state;
      expect(state.wordStartCombo).toBe(2);
    }
    expect(state.combo).toBe(0);
    // ミスで外れた語を打ち切ると、次の語の始まりのコンボは 0
    expect(battleStep(state, FINISH(2)).state.wordStartCombo).toBe(0);
    // ミス1回までで打ち切れば、次の語の始まりのコンボは 3
    let clean = cleanWord(cleanWord(startBattle(null), 0).state, 1).state;
    clean = battleStep(clean, MISS(2)).state;
    expect(clean.wordStartCombo).toBe(2);
    expect(battleStep(clean, FINISH(2)).state.wordStartCombo).toBe(3);
  });

  it("語の途中の正しいキーでは、何も起きない", () => {
    const step = battleStep(startBattle(null), { wordIndex: 0, isCorrect: true, wordFinished: false });
    expect(step).toEqual({ state: startBattle(null), attack: false, guardFailed: false, guardBlocked: false });
  });
});

describe("battleStep のガード", () => {
  it("ガードの語をミスなしで打ち切ると成功（1回だけ）", () => {
    let state = startBattle(1);
    state = cleanWord(state, 0).state;
    const guarded = cleanWord(state, 1);
    expect(guarded.blocked).toBe(true);
    expect(guarded.state.guard).toBe("blocked");
    // その後の語では、もう何も起きない
    const after = battleStep(guarded.state, MISS(2));
    expect(after.guardFailed).toBe(false);
    expect(after.state.guard).toBe("blocked");
  });

  it(`ガードの語のミスは ${GUARD_MISSES_ALLOWED} 回まで許す。そのまま打ち切ればガード成功（コンボにも数える）`, () => {
    let state = cleanWord(startBattle(1), 0).state;
    for (let miss = 0; miss < GUARD_MISSES_ALLOWED; miss += 1) {
      const step = battleStep(state, MISS(1));
      expect(step.guardFailed).toBe(false);
      state = step.state;
    }
    expect(state.guard).toBe("pending");
    expect(state.guardMisses).toBe(GUARD_MISSES_ALLOWED);
    const finished = battleStep(state, FINISH(1));
    expect(finished.guardBlocked).toBe(true);
    expect(finished.state.guard).toBe("blocked");
    // ミスが許す数までなので、コンボにも数える（1語目と合わせて 2）
    expect(finished.attack).toBe(false);
    expect(finished.state.combo).toBe(2);
  });

  it("許す数を超えたミスの瞬間に失敗。その後のミスでは、もう失敗は起きない", () => {
    let state = cleanWord(startBattle(1), 0).state;
    for (let miss = 0; miss < GUARD_MISSES_ALLOWED; miss += 1) {
      state = battleStep(state, MISS(1)).state;
    }
    const over = battleStep(state, MISS(1));
    expect(over.guardFailed).toBe(true);
    expect(over.state.guard).toBe("failed");
    const again = battleStep(over.state, MISS(1));
    expect(again.guardFailed).toBe(false);
    // 打ち切っても成功にはならない
    const finished = battleStep(again.state, FINISH(1));
    expect(finished.guardBlocked).toBe(false);
    expect(finished.state.guard).toBe("failed");
  });

  it("ガードの語以外のミスは、ガードのミスに数えない", () => {
    const state = battleStep(battleStep(startBattle(3), MISS(1)).state, MISS(2)).state;
    expect(state.guardMisses).toBe(0);
  });

  it("ガードの語より前のミスは、ガードに関係ない", () => {
    const step = battleStep(startBattle(3), MISS(2));
    expect(step.guardFailed).toBe(false);
    expect(step.state.guard).toBe("pending");
  });

  it("加速攻撃の無い試合では、何をしてもガードは起きない", () => {
    const step = battleStep(startBattle(null), MISS(0));
    expect(step.guardFailed).toBe(false);
  });

  it("ガード成功とコンボ攻撃は、同じキーで両方起きることがある", () => {
    let state = startBattle(2);
    state = cleanWord(state, 0).state;
    state = cleanWord(state, 1).state;
    const third = cleanWord(state, 2);
    expect(third.attack).toBe(true);
    expect(third.blocked).toBe(true);
  });
});

describe("wordsToNextAttack と guardPhase", () => {
  it("次のコンボ攻撃まで、あと何語か", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(wordsToNextAttack)).toEqual([3, 2, 1, 3, 2, 1, 3]);
  });

  it("ガードの見せ方は、語の位置と結果で決まる", () => {
    const state = startBattle(4);
    expect(guardPhase(state, 0)).toBe("upcoming");
    expect(guardPhase(state, 3)).toBe("warning");
    expect(guardPhase(state, 4)).toBe("active");
    expect(guardPhase({ ...state, guard: "blocked" }, 5)).toBe("blocked");
    expect(guardPhase({ ...state, guard: "failed" }, 4)).toBe("failed");
    expect(guardPhase(startBattle(null), 0)).toBe("none");
  });
});

describe("matchStuns（CPU が止まる区間）", () => {
  // 通常レースは ◆ の計算（stunIntervals）をそのまま使い、コンボ攻撃を混ぜないことを確かめる。
  // stunIntervals 自体が前と同じ結果かは、変えていない cpuRival.test.ts と matchSimulation.test.ts が守っている
  it("通常レースは ◆ の計算をそのまま使う（コンボ攻撃は混ぜない）", () => {
    const weak = [1000, 1100, 3000, 5000, 7000, 9000, 11000];
    expect(matchStuns("race", weak, [2000, 4000])).toEqual(
      stunIntervals(weak, WEAK_POINT_STUN_MS, WEAK_POINT_STUN_TOTAL_CAP_MS),
    );
  });

  it("BATTLE RACE のコンボ攻撃は 0.5秒止める", () => {
    expect(matchStuns("battle", [], [2000])).toEqual([{ startMs: 2000, endMs: 2000 + COMBO_ATTACK_STUN_MS }]);
  });

  it("◆ だけの合計は、通常レースは 1.0秒まで、BATTLE RACE は 0.5秒まで", () => {
    const weak = [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000];
    expect(totalStunMs(matchStuns("race", weak, []))).toBe(WEAK_POINT_STUN_TOTAL_CAP_MS);
    expect(totalStunMs(matchStuns("battle", weak, []))).toBe(BATTLE_WEAK_STUN_TOTAL_CAP_MS);
  });

  it("◆ の上限と合計の上限の差は、コンボ攻撃2回分", () => {
    expect(BATTLE_STUN_TOTAL_CAP_MS - BATTLE_WEAK_STUN_TOTAL_CAP_MS).toBe(COMBO_ATTACK_STUN_MS * 2);
  });

  it("◆ を使い切った後でも、コンボ攻撃は2回効き、3回目は合計 1.5秒の上限で効かない", () => {
    const weak = [1000, 2000, 3000, 4000, 5000];
    const stuns = matchStuns("battle", weak, [10000, 20000, 30000]);
    // ◆ 0.5秒 + コンボ攻撃 0.5秒 × 2 で上限
    expect(totalStunMs(stuns)).toBe(BATTLE_STUN_TOTAL_CAP_MS);
    expect(stuns.slice(-2)).toEqual([
      { startMs: 10000, endMs: 10500 },
      { startMs: 20000, endMs: 20500 },
    ]);
  });

  it("◆ を打たない人は、コンボ攻撃3回で合計 1.5秒（今までと同じ）", () => {
    expect(totalStunMs(matchStuns("battle", [], [10000, 20000, 30000, 40000]))).toBe(BATTLE_STUN_TOTAL_CAP_MS);
  });

  it("止まっている途中のひるみは延ばし直す（足さない）", () => {
    // ◆ 1000〜1200 の途中、1100 にコンボ攻撃 → 1000〜1600 の1区間
    expect(matchStuns("battle", [1000], [1100])).toEqual([{ startMs: 1000, endMs: 1600 }]);
  });
});

describe("◆ の使い切りと、実際に止まった時間", () => {
  it("◆ だけで上限に届いたら使い切り（通常レース 1.0秒、BATTLE RACE 0.5秒）", () => {
    const weak = [1000, 2000, 3000, 4000, 5000];
    expect(weakStunTotalMs("race", weak)).toBe(1000);
    expect(weakPointsSpent("race", weakStunTotalMs("race", weak), matchStuns("race", weak, []))).toBe(true);
    // BATTLE RACE は 3回（0.6秒のうち 0.5秒）で使い切り。2回（0.4秒）ではまだ
    expect(weakPointsSpent("battle", weakStunTotalMs("battle", [1000, 2000]), matchStuns("battle", [1000, 2000], []))).toBe(false);
    expect(weakStunTotalMs("battle", weak)).toBe(500);
    expect(weakPointsSpent("battle", weakStunTotalMs("battle", weak), matchStuns("battle", weak, []))).toBe(true);
  });

  it("BATTLE RACE では、コンボ攻撃と合わせて 1.5秒に届いたときも使い切り", () => {
    const weak = [1000];
    const stuns = matchStuns("battle", weak, [2000, 3000, 4000]);
    expect(weakStunTotalMs("battle", weak)).toBe(200);
    expect(weakPointsSpent("battle", weakStunTotalMs("battle", weak), stuns)).toBe(true);
    // 通常レースなら、コンボ攻撃は無いので使い切りではない
    expect(weakPointsSpent("race", weakStunTotalMs("race", weak), matchStuns("race", weak, []))).toBe(false);
  });

  it("◆ で実際に止まった時間は、合計の上限で切られた分を数えない", () => {
    // コンボ攻撃3回で 1.5秒を使い切った後の ◆ は、効いていない
    const weak = [9000];
    const stuns = matchStuns("battle", weak, [1000, 2000, 3000]);
    expect(appliedWeakStunMs("battle", weak, stuns)).toBe(0);
    expect(appliedWeakStunMs("battle", [1000], matchStuns("battle", [1000], []))).toBe(200);
  });

  it("上限は試合の種類ごと", () => {
    expect(stunCapMs("race")).toBe(WEAK_POINT_STUN_TOTAL_CAP_MS);
    expect(stunCapMs("battle")).toBe(BATTLE_STUN_TOTAL_CAP_MS);
    expect(weakStunCapMs("race")).toBe(WEAK_POINT_STUN_TOTAL_CAP_MS);
    expect(weakStunCapMs("battle")).toBe(BATTLE_WEAK_STUN_TOTAL_CAP_MS);
  });
});

describe("cpuRushFrom と summarizeBattle", () => {
  it("ガードに失敗した時刻から3秒間、1.3倍", () => {
    expect(cpuRushFrom(1234.6)).toEqual({ startMs: 1235, endMs: 1235 + CPU_RUSH_MS, rate: CPU_RUSH_RATE });
  });

  it("結果のまとめ。加速攻撃の無い試合のガードは none", () => {
    const effect = { attackGainMs: COMBO_ATTACK_STUN_MS, rushLossMs: 0 };
    expect(summarizeBattle({ ...startBattle(3), attacks: 1, guard: "blocked" }, effect, false, true)).toEqual({
      attacks: 1,
      guard: "blocked",
      attackGainMs: COMBO_ATTACK_STUN_MS,
      rushLossMs: 0,
      rushApplied: false,
      rushPrevented: true,
    });
    expect(summarizeBattle(startBattle(null), effect, false, false).guard).toBe("none");
    expect(summarizeBattle({ ...startBattle(3), guard: "failed" }, effect, true, false).rushApplied).toBe(true);
  });
});

describe("battleTimeEffect（攻撃で稼いだ時間と、加速で取られた時間）", () => {
  // ふつうの CPU（45 WPM）で 200 打。ゴールは 50 秒くらいなので、途中の攻撃はどれもゴール前に起きる
  const pace = cpuPaceOf("normal");
  const keys = 200;
  const finish = (stuns: readonly StunInterval[], rushes: readonly RushInterval[]) =>
    cpuFinishMs(pace, keys, stuns, rushes);

  it("何も起きなければ、どちらも 0", () => {
    expect(battleTimeEffect(finish, [], [], [])).toEqual({ attackGainMs: 0, rushLossMs: 0 });
  });

  it("コンボ攻撃1回で、CPU のタイムが 0.5秒延びる", () => {
    const stuns = matchStuns("battle", [], [10_000]);
    const effect = battleTimeEffect(finish, stuns, matchStuns("battle", [], []), []);
    expect(effect.attackGainMs).toBeCloseTo(COMBO_ATTACK_STUN_MS, 6);
    expect(effect.rushLossMs).toBe(0);
  });

  it("◆ の分は、攻撃で稼いだ時間に入れない", () => {
    const weakStarts = [5_000, 6_000];
    const stuns = matchStuns("battle", weakStarts, [10_000]);
    const effect = battleTimeEffect(finish, stuns, appliedWeakStuns("battle", weakStarts, stuns), []);
    expect(effect.attackGainMs).toBeCloseTo(COMBO_ATTACK_STUN_MS, 6);
  });

  // レビューで見つかったバグ（2026-12-20）: 攻撃3回で上限を使い切った後の ◆ は効かないのに、
  // 攻撃が無かった場合の計算では ◆ が効くとして引いていた。稼いだ時間が 1.0秒と、0.5秒少なく出ていた
  it("攻撃で上限を使い切った後の ◆ は、稼いだ時間から引かない", () => {
    const weakStarts = [40_000, 40_200, 40_400];
    const stuns = matchStuns("battle", weakStarts, [10_000, 20_000, 30_000]);
    const weakApplied = appliedWeakStuns("battle", weakStarts, stuns);
    const effect = battleTimeEffect(finish, stuns, weakApplied, []);
    expect(totalStunMs(weakApplied)).toBe(0);
    expect(effect.attackGainMs).toBeCloseTo(BATTLE_STUN_TOTAL_CAP_MS, 6);
  });

  it("◆ と攻撃の順がどちらでも、WEAK HIT の秒と稼いだ時間を足すと、実際に遅れた時間になる", () => {
    const cases = [
      { weak: [40_000, 40_200, 40_400], attacks: [10_000, 20_000, 30_000] },
      { weak: [5_000, 5_200, 5_400], attacks: [10_000, 20_000, 30_000] },
      { weak: [20_000, 40_000], attacks: [10_000, 30_000] },
    ];
    for (const { weak, attacks } of cases) {
      const stuns = matchStuns("battle", weak, attacks);
      const effect = battleTimeEffect(finish, stuns, appliedWeakStuns("battle", weak, stuns), []);
      const delay = finish(stuns, []) - finish([], []);
      expect(appliedWeakStunMs("battle", weak, stuns) + effect.attackGainMs).toBeCloseTo(delay, 6);
    }
  });

  it("加速攻撃1回で、CPU のタイムが 3秒 ×（1.3 − 1）= 0.9秒縮む", () => {
    const rushes = [cpuRushFrom(20_000)];
    const effect = battleTimeEffect(finish, [], [], rushes);
    expect(effect.attackGainMs).toBe(0);
    expect(effect.rushLossMs).toBeCloseTo(CPU_RUSH_MS * (CPU_RUSH_RATE - 1), 6);
  });

  it("CPU がゴールした後の攻撃と加速は、タイムを動かさないので 0", () => {
    const end = finish([], []);
    const stuns = matchStuns("battle", [], [end + 1_000]);
    const effect = battleTimeEffect(finish, stuns, [], [cpuRushFrom(end + 1_000)]);
    expect(effect).toEqual({ attackGainMs: 0, rushLossMs: 0 });
  });

  it("上限で切られた攻撃は数えない（合計 1.5秒まで）", () => {
    const stuns = matchStuns("battle", [], [10_000, 15_000, 20_000, 25_000]);
    const effect = battleTimeEffect(finish, stuns, [], []);
    expect(effect.attackGainMs).toBeCloseTo(BATTLE_STUN_TOTAL_CAP_MS, 6);
  });
});

describe("attackResult（コンボ攻撃が効いたか）", () => {
  it("止まる時間が増えたら hit", () => {
    expect(attackResult(true, 200, 700)).toBe("hit");
  });

  it("上限に届いていて増えなければ capped", () => {
    expect(attackResult(true, BATTLE_STUN_TOTAL_CAP_MS, BATTLE_STUN_TOTAL_CAP_MS)).toBe("capped");
  });

  it("CPU がもうゴールしていたら、止まる時間に関係なく cpuFinished（上限とは言わない）", () => {
    expect(attackResult(false, 0, 0)).toBe("cpuFinished");
    expect(attackResult(false, BATTLE_STUN_TOTAL_CAP_MS, BATTLE_STUN_TOTAL_CAP_MS)).toBe("cpuFinished");
  });
});

describe("guardView（ガードの欄に出す文の種類）", () => {
  const running = { guardMisses: 0, cpuFinished: false, rushApplied: false, cpuRushing: false };

  it("ガードの語で許す数までミスしたら、もうミスできないことを伝える（activeLastChance）", () => {
    expect(guardView("active", { ...running, guardMisses: GUARD_MISSES_ALLOWED })).toBe("activeLastChance");
    expect(guardView("active", { ...running, guardMisses: GUARD_MISSES_ALLOWED - 1 })).toBe("active");
    // CPU がゴールした後は、ミスの数に関係なく加速攻撃はなし
    expect(guardView("active", { ...running, guardMisses: GUARD_MISSES_ALLOWED, cpuFinished: true })).toBe(
      "cpuFinished",
    );
  });

  it("ふつうは段階のまま", () => {
    expect(guardView("upcoming", running)).toBe("upcoming");
    expect(guardView("warning", running)).toBe("warning");
    expect(guardView("active", running)).toBe("active");
    expect(guardView("blocked", running)).toBe("blocked");
    expect(guardView("none", running)).toBe("none");
  });

  it("失敗して加速したら、加速している間は failedRushing、終わったら failed", () => {
    expect(guardView("failed", { ...running, rushApplied: true, cpuRushing: true })).toBe("failedRushing");
    expect(guardView("failed", { ...running, rushApplied: true, cpuRushing: false })).toBe("failed");
    // 加速した後に CPU がゴールしても、加速したことは本当なので failed のまま
    expect(guardView("failed", { ...running, cpuFinished: true, rushApplied: true, cpuRushing: false })).toBe("failed");
  });

  it("CPU がゴールした後は、予告・ガード中も、加速しなかった失敗も cpuFinished（加速したとは言わない）", () => {
    const finished = { guardMisses: 0, cpuFinished: true, rushApplied: false, cpuRushing: false };
    expect(guardView("upcoming", finished)).toBe("cpuFinished");
    expect(guardView("warning", finished)).toBe("cpuFinished");
    expect(guardView("active", finished)).toBe("cpuFinished");
    expect(guardView("failed", finished)).toBe("cpuFinished");
    // 成功は、CPU がゴールした後でも成功のまま
    expect(guardView("blocked", finished)).toBe("blocked");
  });
});
