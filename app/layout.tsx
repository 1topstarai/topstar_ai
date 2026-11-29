import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "EVERYTHING CAREERS",
  description: "Discover jobs. Build skills. Prove what you can do. A privacy-first career platform inside ChatGPT.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-slate-900 antialiased">{children}</body>
    </html>
  );
}
