import Link from "next/link";

export default function ExplorePage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <header className="flex h-16 items-center justify-between border-b border-slate-200 px-5 sm:px-8">
        <Link href="/" aria-label="topstar.ai home" className="text-xl font-semibold tracking-tight">
          topstar<span className="text-indigo-600">.</span>ai
        </Link>
        <Link href="/" className="text-sm font-medium text-slate-600 transition hover:text-slate-950">
          Back to home
        </Link>
      </header>
      <section aria-label="Explore" className="w-full">
        <iframe
          title="Explore the Topstar experience"
          src="https://openwidgets.github.io/topstar_ai/?utm_source=chatgpt.com"
          className="block h-[calc(100svh-4rem)] min-h-[calc(100svh-4rem)] w-full border-0 bg-white sm:h-[calc(100vh-4rem)] sm:min-h-[720px]"
          loading="eager"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="clipboard-read; clipboard-write; fullscreen"
          allowFullScreen
          sandbox="allow-forms allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads"
        />
      </section>
    </main>
  );
}
