直前の自分の報告（または、おぐこうが指定した内容）を、貼り付けできる形でクリップボードに入れる。

1. 報告の全文を、docs/private/last_report.md に UTF-8 で書く（docs/private/ は git に入らない）。上書きでよい
2. 次のコマンドで、クリップボードに入れる
   Get-Content -Raw -Encoding UTF8 docs/private/last_report.md | Set-Clipboard
3. 「コピーした。貼り付けてね」とだけ言う。報告の中身を、もう一度画面に出さない

ルール: Markdown に太字の記号 ** は使わない。報告にコードや長い出力が含まれるときも、省略せず全文を書く。
