import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Newsreader, Vollkorn } from "next/font/google";
import "./globals.css";

const vollkorn = Vollkorn({
  variable: "--font-vollkorn",
  subsets: ["latin"],
  weight: "600",
});
const hanken = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin"],
  weight: ["400", "500"],
});
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "DaunSehat AI",
  description:
    "Foto daun tanaman, lihat kemungkinan penyakitnya dan cara menanganinya.",
};

export const viewport: Viewport = { themeColor: "#f3eedd" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${vollkorn.variable} ${hanken.variable} ${newsreader.variable} h-full`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
