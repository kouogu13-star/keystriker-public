import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { SessionStorageError } from "./localSessionRepository";
import { classifyStorageError, nextStorageFailed } from "./storageStatus";

describe("nextStorageFailed", () => {
  it("一度失敗しても、その後保存できたら注意を消す（見直しで見つけたバグ）", () => {
    expect(nextStorageFailed(true, "succeeded")).toBe(false);
  });

  it("保存できない失敗なら、注意を出す", () => {
    expect(nextStorageFailed(false, "storageError")).toBe(true);
  });

  it("想定外のエラーでは、今の表示を変えない", () => {
    expect(nextStorageFailed(false, "unexpectedError")).toBe(false);
    expect(nextStorageFailed(true, "unexpectedError")).toBe(true);
  });
});

describe("classifyStorageError", () => {
  it("ブラウザが保存を許さない失敗は storageError", () => {
    expect(classifyStorageError(new SessionStorageError("write", new Error("QuotaExceededError")))).toBe("storageError");
  });

  it("それ以外は unexpectedError（握りつぶさず、画面側でコンソールに出す）", () => {
    expect(classifyStorageError(new TypeError("x is undefined"))).toBe("unexpectedError");
    expect(classifyStorageError("文字のエラー")).toBe("unexpectedError");
  });
});
