import { describe, expect, it } from "vitest";
import type { SessionRecord } from "@/types/typing";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import {
  LocalSessionRepository,
  SESSION_STORAGE_KEY,
  SessionStorageError,
  type KeyValueStorage,
} from "./localSessionRepository";

/** メモリ上の偽物の localStorage。読み書きの失敗も起こせる */
class FakeStorage implements KeyValueStorage {
  readonly data = new Map<string, string>();
  failRead = false;
  failWrite = false;

  getItem(key: string): string | null {
    if (this.failRead) {
      throw new Error("SecurityError");
    }
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrite) {
      throw new Error("QuotaExceededError");
    }
    this.data.set(key, value);
  }
}

function record(id: string): SessionRecord {
  return {
    version: 1,
    id,
    language: "ja",
    topicId: "it-01",
    cpu: { kind: "fixed", speed: "normal", wpm: 45, reactionMs: 400 },
    playedAt: 1_760_000_000_000,
    durationMs: 3000,
    reactionMs: 500,
    firstKeyCorrect: true,
    correctKeys: 13,
    misses: [],
  };
}

function setup(maxRecords?: number): { storage: FakeStorage; repository: LocalSessionRepository } {
  const storage = new FakeStorage();
  return { storage, repository: new LocalSessionRepository(() => storage, maxRecords) };
}

describe("LocalSessionRepository", () => {
  it("何も保存していなければ 0件", async () => {
    const { repository } = setup();
    expect(await repository.findAll()).toEqual([]);
  });

  it("保存した順（古い順）に読める", async () => {
    const { repository } = setup();
    await repository.save(record("a"));
    await repository.save(record("b"));
    expect((await repository.findAll()).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("決まったキーの下に、JSON の配列で入る", async () => {
    const { storage, repository } = setup();
    await repository.save(record("a"));
    const text = storage.data.get(SESSION_STORAGE_KEY);
    expect(text).toBeDefined();
    expect(JSON.parse(text ?? "null")).toEqual([record("a")]);
  });

  it("上限を超えたら、古いものから消す", async () => {
    const { repository } = setup(3);
    for (const id of ["a", "b", "c", "d"]) {
      await repository.save(record(id));
    }
    expect((await repository.findAll()).map((r) => r.id)).toEqual(["b", "c", "d"]);
  });

  it("作り直しても（ページを読み込み直しても）、同じ保存場所なら残っている", async () => {
    const storage = new FakeStorage();
    await new LocalSessionRepository(() => storage).save(record("a"));
    expect((await new LocalSessionRepository(() => storage).findAll()).map((r) => r.id)).toEqual(["a"]);
  });

  it("形の合わない記録は外して読む", async () => {
    const { storage, repository } = setup();
    storage.data.set(SESSION_STORAGE_KEY, JSON.stringify([record("a"), { id: "broken" }, 42, record("b")]));
    expect((await repository.findAll()).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("JSON として読めない・配列でないときは 0件として扱う（アプリは止めない）", async () => {
    const { storage, repository } = setup();
    storage.data.set(SESSION_STORAGE_KEY, "{壊れた");
    expect(await repository.findAll()).toEqual([]);
    storage.data.set(SESSION_STORAGE_KEY, JSON.stringify({ id: "a" }));
    expect(await repository.findAll()).toEqual([]);
  });

  it("壊れたデータの後に保存すると、読める記録だけで上書きされる", async () => {
    const { storage, repository } = setup();
    storage.data.set(SESSION_STORAGE_KEY, JSON.stringify([{ id: "broken" }, record("a")]));
    await repository.save(record("b"));
    expect(JSON.parse(storage.data.get(SESSION_STORAGE_KEY) ?? "null")).toEqual([record("a"), record("b")]);
  });

  it("新しい版が書いた記録（version が今より大きい）は、読めないが、保存しても消さない", async () => {
    const { storage, repository } = setup();
    const newer = { version: 3, id: "future", somethingNew: true };
    storage.data.set(SESSION_STORAGE_KEY, JSON.stringify([record("a"), newer, { version: 2.5 }, { version: "3" }]));
    expect((await repository.findAll()).map((r) => r.id)).toEqual(["a"]);
    await repository.save(record("b"));
    expect(JSON.parse(storage.data.get(SESSION_STORAGE_KEY) ?? "null")).toEqual([record("a"), newer, record("b")]);
  });

  it("新しい版の記録も、上限を超えたら古いものから消す", async () => {
    const { storage, repository } = setup(2);
    storage.data.set(SESSION_STORAGE_KEY, JSON.stringify([{ version: 3, id: "old" }, record("a")]));
    await repository.save(record("b"));
    expect(JSON.parse(storage.data.get(SESSION_STORAGE_KEY) ?? "null")).toEqual([record("a"), record("b")]);
  });

  it("読めないとき（保存がブロックされている）は SessionStorageError", async () => {
    const { storage, repository } = setup();
    storage.failRead = true;
    await expect(repository.findAll()).rejects.toBeInstanceOf(SessionStorageError);
    await expect(repository.save(record("a"))).rejects.toBeInstanceOf(SessionStorageError);
  });

  it("書けないとき（容量いっぱいなど）は SessionStorageError。前の記録はそのまま", async () => {
    const { storage, repository } = setup();
    await repository.save(record("a"));
    storage.failWrite = true;
    await expect(repository.save(record("b"))).rejects.toBeInstanceOf(SessionStorageError);
    expect((await repository.findAll()).map((r) => r.id)).toEqual(["a"]);
  });

  it("保存場所そのものに触れないときも SessionStorageError", async () => {
    const repository = new LocalSessionRepository(() => {
      throw new SessionStorageError("read", new Error("SecurityError"));
    });
    await expect(repository.findAll()).rejects.toBeInstanceOf(SessionStorageError);
  });
});
