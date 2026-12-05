import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { localDateInTimeZone } from "../../lib/local-date";
import { ReviewSession } from "../review-session";

export const instant = false;
type Props = { searchParams: Promise<{ topic?: string }> };

export default async function ReviewPage({ searchParams }: Props) {
  const { topic } = await searchParams;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/login");

  const [{ data: profile, error: profileError }, { data: megas, error: megaError }, { data: topics, error: topicError }] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", claims.claims.sub).maybeSingle(),
    supabase.from("mega_subjects").select("id").is("archived_at", null).limit(1000),
    supabase.from("mini_subjects").select("id, name, mega_subject_id").is("archived_at", null).limit(1000),
  ]);
  const activeMegaIds = new Set((megas ?? []).map((row) => row.id));
  const activeTopics = (topics ?? []).filter((row) => activeMegaIds.has(row.mega_subject_id));
  const activeIds = activeTopics.map((row) => row.id);
  if (topic && !activeIds.includes(topic)) redirect("/review");
  const scopedIds = topic ? [topic] : activeIds;
  const today = localDateInTimeZone(profile?.timezone ?? "UTC");
  // shortcut: the configured API row limit is 1,000; add pagination if a review queue can exceed it.
  const { data: cards, error: cardError } = scopedIds.length ? await supabase.from("flashcards")
    .select("id, mini_subject_id, question, answer, version, due_on")
    .in("mini_subject_id", scopedIds).is("archived_at", null)
    .order("created_at").limit(1000) : { data: [], error: null };
  const currentTopic = activeTopics.find((row) => row.id === topic);
  const loadError = profileError || megaError || topicError || cardError;

  return <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-8 sm:px-8">
    <header className="flex items-center justify-between border-b border-zinc-200 pb-5">
      <Link className="text-sm font-semibold tracking-[0.2em] text-emerald-800" href="/">BACKROOM</Link>
      <nav aria-label="Primary" className="flex flex-wrap gap-4 text-sm"><Link className="underline" href="/history">History</Link><Link className="underline" href="/analytics">Analytics</Link><Link className="underline" href="/graph">Graph</Link><Link className="underline" href="/">Library</Link></nav>
    </header>
    <p className="mt-10 text-sm font-medium tracking-wide text-emerald-800">REVIEW SESSION</p>
    <h1 className="mt-2 text-4xl font-semibold">{currentTopic?.name ?? "All cards"}</h1>
    <p className="mb-6 mt-3 text-zinc-600">{cards?.length ?? 0} cards · {today} · {profile?.timezone ?? "UTC"}</p>
    {loadError ? <p className="rounded-lg bg-red-50 p-4 text-red-800" role="alert">Your review queue could not be loaded. Refresh to try again.</p> : <ReviewSession cards={(cards ?? []).map(({ id, question, answer, version }) => ({ id, question, answer, version }))} />}
  </main>;
}
