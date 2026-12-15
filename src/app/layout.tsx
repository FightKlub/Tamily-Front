import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const tamil = localFont({
  src: "../fonts/TiroTamil-Regular.ttf", variable: "--font-tamil", display: "swap" });

export const metadata: Metadata = { title: "Tamily", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F5EFE6" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={tamil.variable}>
      <body>{children}</body>
    </html>
  );
}
