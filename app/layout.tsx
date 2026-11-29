import "./globals.css";
import type { Metadata, Viewport } from "next";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#203d32" };

export const metadata: Metadata = {
  title: "topstar.ai — Your first job starts with your potential",
  description: "Find entry-level jobs, build practical skills and prove what you can do. A privacy-first career platform inside ChatGPT.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
