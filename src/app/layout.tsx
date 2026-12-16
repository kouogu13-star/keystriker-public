import type { Metadata } from "next";
import { Chakra_Petch, Dela_Gothic_One, Zen_Kaku_Gothic_New } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { PerfOverlay } from "@/components/PerfOverlay";
import "./globals.css";

// フォントは3つ（docs/design/keystriker-v4/README.md）。next/font が自前で配信するので、表示のたびに Google へ取りに行かない。
// どれも CSS 変数にして、globals.css の --font-display / --font-body / --font-label から使う。
// 日本語の文字は数が多いので、先読み（preload）するのは英字（latin）だけにし、日本語は使う文字の分を後から読む

/** ロゴ、お題の大きな文字、大きな数字、NEXT KEY */
const dela = Dela_Gothic_One({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-dela",
  display: "swap",
});

/** 本文、かなの列（900）、ボタン */
const zen = Zen_Kaku_Gothic_New({
  weight: ["500", "700", "900"],
  subsets: ["latin"],
  variable: "--font-zen",
  display: "swap",
});

/** 英字のラベル（TARGET、TIME、WPM など） */
const chakra = Chakra_Petch({
  weight: ["600", "700"],
  subsets: ["latin"],
  variable: "--font-chakra",
  display: "swap",
});

const description = "あなたと同じ速さで強くなるライバルと競う、日本語タイピングレース。苦手キーが CPU の弱点になる";

// openGraph は、LINE・Discord・X などに URL を貼ったときのカードの表示（公開前レビュー 4-1、2026-11-07）。
// 画像は同じフォルダの opengraph-image.png を Next.js が自動で og:image にする。
// metadataBase は書いていない。Vercel では公開した URL を Next.js が自動で使う。独自ドメインにしたら、ここに足す
export const metadata: Metadata = {
  title: "KEY STRIKER",
  description,
  openGraph: {
    title: "KEY STRIKER",
    description,
    siteName: "KEY STRIKER",
    locale: "ja_JP",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "KEY STRIKER",
    description,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${dela.variable} ${zen.variable} ${chakra.variable}`}>
      <body>
        {/* 背景の横に流れる光（飾り。globals.css の .backdrop-light）。格子と走査線は body の疑似要素で描く */}
        <div className="backdrop-light" aria-hidden="true" />
        {children}
        {/* ?perf を付けて開いたときだけ、遅れの計測を右下に出す（PerfOverlay.tsx） */}
        <PerfOverlay />
        {/* 何人が来たかを数える Vercel のアクセス解析（2026-12-16）。数えるのはページを開いた回数だけで、打ったキーや記録は送らない。
            無料プランは月 5万件まで。超えたら数えるのが止まるだけで、お金はかからない。Vercel の管理画面で有効にしないと動かない */}
        <Analytics />
      </body>
    </html>
  );
}
