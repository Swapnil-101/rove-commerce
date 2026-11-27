import { cookies } from "next/headers";
import { Dashboard } from "@/components/dashboard";
import type { Dashboard as Summary } from "@/lib/types";
export const dynamic = "force-dynamic";
export default async function DashboardPage() {
  const jar = await cookies();
  let initial: Summary | undefined;
  try {
    const res = await fetch(
      `${process.env.API_INTERNAL_URL || "http://127.0.0.1:4000"}/api/dashboard?days=30`,
      {
        headers: { Cookie: jar.toString() },
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      },
    );
    if (res.ok) initial = await res.json();
  } catch {}
  return <Dashboard initial={initial} />;
}
