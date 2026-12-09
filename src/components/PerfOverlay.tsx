"use client";

// 遅れの計測用の小さな表示（2026-12-07）。URL に ?perf を付けて開いたときだけ、画面の右下に出る。
// おぐこうの PC で「打っている間ずっと遅れる」と感じたが、自動で操作する計測ではその PC の数字が取れなかったため、
// 本人が普通に遊びながら、その PC での実際の数字を見られるようにする。
// 測るもの:
//   - キー → 描画: キーを押してから、その後の最初の描き直しが終わるまで（ミリ秒）。最近50キーの中央値・95%・最大
//   - FPS: 1秒あたりの描き直しの回数（最近1秒）
//   - 長い処理: 50ミリ秒を超えて画面が止まった回数（ブラウザが対応していれば）
// 数を出すのに React の state は使わない（計測のために描き直しを増やすと、測る数字がずれるため）

import { useEffect, useRef } from "react";

const KEEP_KEYS = 50;

function percentile(sorted: readonly number[], rate: number): number {
  if (sorted.length === 0) {
    return 0;
  }
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * rate))] ?? 0;
}

export function PerfOverlay() {
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (box === null || !new URLSearchParams(window.location.search).has("perf")) {
      return;
    }
    box.hidden = false;
    const latencies: number[] = [];
    const frameTimes: number[] = [];
    let longTasks = 0;
    let stopped = false;

    const onKeyDown = (event: KeyboardEvent): void => {
      const pressedAt = event.timeStamp;
      // 次の描き直しの直後（rAF の中で setTimeout 0）を、画面に出た時刻とみなす
      requestAnimationFrame(() => {
        setTimeout(() => {
          latencies.push(performance.now() - pressedAt);
          if (latencies.length > KEEP_KEYS) {
            latencies.shift();
          }
        }, 0);
      });
    };
    window.addEventListener("keydown", onKeyDown, true);

    const onFrame = (time: number): void => {
      frameTimes.push(time);
      while (frameTimes.length > 0 && (frameTimes[0] ?? 0) < time - 1000) {
        frameTimes.shift();
      }
      if (!stopped) {
        requestAnimationFrame(onFrame);
      }
    };
    requestAnimationFrame(onFrame);

    // 長い処理（longtask）を数えられないブラウザでは、数えずに「-」と出す。対応しているかを先に確かめるので、try は要らない
    let observer: PerformanceObserver | null = null;
    if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask") === true) {
      observer = new PerformanceObserver((list) => {
        longTasks += list.getEntries().length;
      });
      observer.observe({ type: "longtask" });
    }

    const timer = setInterval(() => {
      const sorted = [...latencies].sort((a, b) => a - b);
      box.textContent =
        `キー→描画 中央 ${Math.round(percentile(sorted, 0.5))}ms / 95% ${Math.round(percentile(sorted, 0.95))}ms / ` +
        `最大 ${Math.round(sorted[sorted.length - 1] ?? 0)}ms（${sorted.length}キー）\n` +
        `FPS ${frameTimes.length}　長い処理 ${observer === null ? "-" : longTasks}回`;
    }, 500);

    return () => {
      stopped = true;
      clearInterval(timer);
      observer?.disconnect();
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);

  return (
    <div
      ref={boxRef}
      hidden
      aria-hidden="true"
      style={{
        position: "fixed",
        right: 8,
        bottom: 8,
        zIndex: 1000,
        padding: "6px 10px",
        background: "rgba(0, 0, 0, 0.75)",
        color: "#fff",
        font: "12px/1.5 monospace",
        whiteSpace: "pre",
        pointerEvents: "none",
      }}
    />
  );
}
