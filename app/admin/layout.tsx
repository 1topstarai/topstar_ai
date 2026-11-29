import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · EVERYTHING CAREERS", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await currentUser();
  if (!u?.isAdmin) notFound(); // do not reveal the admin area to non-admins
  const links = [["", "Dashboard"], ["users", "Users"], ["jobs", "Jobs"], ["payments", "Payments"], ["pricing", "Pricing"], ["privacy", "Privacy"]];
  return (
    <div className="mx-auto max-w-6xl p-6">
      <nav aria-label="Admin" className="mb-6 flex flex-wrap gap-4 border-b pb-3">
        {links.map(([p, l]) => <Link key={p} href={`/admin/${p}`} className="underline">{l}</Link>)}
        <span className="ml-auto text-sm opacity-60">{u.email}</span>
      </nav>
      {children}
    </div>
  );
}
