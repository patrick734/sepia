import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Providers } from "@/components/providers";
import { Sidebar } from "@/components/sidebar";
import { Welcome } from "@/components/welcome";
import { chain, SITE_NAME, SITE_URL } from "@/lib/config";
import { themeScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  ...(SITE_URL ? { metadataBase: new URL(SITE_URL) } : {}),
  title: { default: `${SITE_NAME} · launch coins on ${chain.name}`, template: `%s · ${SITE_NAME}` },
  description: `Launch a coin on ${chain.name} straight into a Uniswap v4 pool with locked liquidity, and earn creator fees in ETH.`,
  applicationName: SITE_NAME,
  openGraph: { type: "website", siteName: SITE_NAME },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0b" },
    { media: "(prefers-color-scheme: light)", color: "#f6f6f7" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh font-sans">
        <Providers>
          <Sidebar />
          <main className="lg:pl-[216px]">
            <div className="mx-auto w-full max-w-[1180px] px-4 pt-6 pb-24 sm:px-6 lg:pt-10 lg:pb-10">{children}</div>
          </main>
          <Welcome />
        </Providers>
      </body>
    </html>
  );
}
