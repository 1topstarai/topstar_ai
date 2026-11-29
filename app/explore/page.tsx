export default function ExplorePage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <section aria-label="Explore" className="w-full">
        <iframe
          title="Topstar AI Jobs"
          src="https://1topstarai.github.io/topstar-ai-jobs/"
          className="block h-screen min-h-screen w-full border-0 bg-white"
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
