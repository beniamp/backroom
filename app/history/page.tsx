import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";

export const instant = false;

export default async function HistoryPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/login");
  const { data: rows, error } = await supabase.from("review_logs")
    .select("id, mini_subject_id, result, reviewed_at, local_date, timezone, previous_interval_days, resulting_interval_days, previous_streak, resulting_streak, previous_due_on, resulting_due_on")
    .is("undone_at", null).order("reviewed_at", { ascending: false }).limit(100);
  const {data:practice}=await supabase.from("practice_logs").select("id,result,reviewed_at").is("undone_at",null).order("reviewed_at",{ascending:false}).limit(100);
  const ids = [...new Set((rows ?? []).map((row) => row.mini_subject_id))];
  const { data: topics } = ids.length ? await supabase.from("mini_subjects").select("id, name").in("id", ids) : { data: [] };
  const names = new Map((topics ?? []).map((row) => [row.id, row.name]));

  return <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-8 sm:px-8">
    <header className="flex items-center justify-between border-b border-zinc-200 pb-5">
      <Link className="text-sm font-semibold tracking-[0.2em] text-emerald-800" href="/">BACKROOM</Link>

    </header>
    <p className="mt-6"><Link className="underline" href="/analytics">Learning statistics</Link></p>
    <h1 className="mt-10 text-4xl font-semibold">Progress ? scheduled reviews</h1>
    <p><Link href="/">Today</Link> ? <Link href="/library">Library</Link></p><details className="mt-6"><summary>Practice activity ({practice?.length ?? 0} recent answers; excluded from scheduled statistics)</summary>{practice?.map(p=><p key={p.id}>{p.reviewed_at} ? {p.result}</p>)}</details>
    <p className="mt-3 text-zinc-600">Your 100 most recent reviews.</p>
    {error ? <p className="mt-6 rounded-lg bg-red-50 p-4 text-red-800" role="alert">History could not be loaded.</p> : rows?.length ? <ol className="mt-6 divide-y divide-zinc-200">
      {rows.map((row) => <li className="py-5" key={row.id}>
        <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">{names.get(row.mini_subject_id) ?? "Archived topic"}</h2><time className="text-sm text-zinc-500" dateTime={row.reviewed_at}>{row.local_date} · {row.timezone}</time></div>
        <p className="mt-2 text-sm">{row.result === "remembered" ? "Remembered" : "Forgot"} · interval {row.previous_interval_days} → {row.resulting_interval_days} days · streak {row.previous_streak} → {row.resulting_streak}</p>
        <p className="mt-1 text-xs text-zinc-500">Due {row.previous_due_on} → {row.resulting_due_on}</p>
      </li>)}
    </ol> : <p className="mt-6 text-zinc-600">No reviews yet.</p>}
  </main>;
}
