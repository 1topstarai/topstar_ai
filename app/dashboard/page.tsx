import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DashboardRouter() {
  const user = await currentUser();
  if (!user) redirect("/auth/login?next=%2Fdashboard");
  if (user.roles.includes("fresher")) redirect("/dashboard/fresher");
  if (user.roles.includes("employer")) redirect("/dashboard/employer");
  redirect("/connect");
}
