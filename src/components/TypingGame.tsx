"use client";

// ゲーム全体。いまのお題の番号を持ち、盤面（TypingBoard）に1つずつ渡す。
// お題を打ち切って Enter を押すと、次のお題に進む。最後のお題の次は、最初に戻る。

import { useCallback, useState } from "react";
import { getMessages } from "@/lib/messages";
import { nextTopicIndex, TOPICS } from "@/lib/topics";
import { TypingBoard } from "./TypingBoard";

export function TypingGame() {
  const m = getMessages();
  const [index, setIndex] = useState(0);
  const topic = TOPICS[index];

  // 盤面の useEffect が毎回つなぎ直しにならないよう、関数を使い回す
  const goNext = useCallback(() => {
    setIndex((current) => nextTopicIndex(current, TOPICS.length));
  }, []);

  if (topic === undefined) {
    // お題が0個のとき（データの作り間違い）。何も打てないことを伝える
    return <p role="alert">{m.noTopics}</p>;
  }

  return (
    <TypingBoard
      // key を番号にすると、お題が変わるたびに盤面を作り直す。
      // エンジン・打鍵ログ・ミスの跡が、前のお題から持ち越されないようにするため
      key={index}
      topic={topic}
      counter={m.topicCounter(`${index + 1} / ${TOPICS.length}`)}
      onNext={goNext}
    />
  );
}
