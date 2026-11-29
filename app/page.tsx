import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-8">
      <h1 className="text-3xl font-bold">EVERYTHING CAREERS</h1>
      <p className="text-xl">Find your next opportunity.</p>
      <p className="opacity-75">Discover jobs. Build skills. Prove what you can do.</p>
      <p>
        EVERYTHING CAREERS runs inside ChatGPT. Create your account here, pay for access, then connect it to ChatGPT with one click — no keys or tokens to copy.
        You own your identity: employers see only a random candidate ID and demonstrated skills until you approve a specific request.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link className="rounded bg-blue-600 px-4 py-2 text-white" href="/auth/login?role=fresher">I'm a fresher</Link>
        <Link className="rounded border px-4 py-2" href="/auth/login?role=employer">I'm an employer</Link>
        <Link className="rounded border px-4 py-2" href="/connect">Connect to ChatGPT</Link>
        <Link className="rounded border px-4 py-2" href="/privacy">Privacy dashboard</Link>
      </div>
      <p className="text-xs opacity-60">Scores describe demonstrated skills on assessed tasks. They are not certifications and not a guarantee of employment.</p>
    </main>
  );
}
