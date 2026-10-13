// お題のデータ。画面とエンジンから切り離して、ここに置く。
// reading は「打つ内容」（日本語ならひらがな）。text は画面に見せる文字。

export interface Topic {
  /** 画面に表示するお題 */
  readonly text: string;
  /** 打つ内容。日本語エンジンは、ひらがなだけを受け付ける */
  readonly reading: string;
}

/** 最初のお題。数を増やすのは、タスク4（次のお題に進む）でやる */
export const FIRST_TOPIC: Topic = {
  text: "桜が咲く",
  reading: "さくらがさく",
};
