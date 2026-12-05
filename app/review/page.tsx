import { Reminders } from "../reminders";
import { allRows } from "../../lib/all-rows";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { localDateInTimeZone } from "../../lib/local-date";
import { ReviewSession } from "../review-session";

export const instant = false;
type Props = { searchParams: Promise<{ topic?: string; mode?: string }> };

export default async function ReviewPage({ searchParams }: Props) {
  const { topic, mode } = await searchParams;
  const practice = mode === "practice";
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/login");

  const [{ data: profile, error: profileError }, { data: megas, error: megaError }, { data: topics, error: topicError }] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", claims.claims.sub).maybeSingle(),
    allRows((from,to)=>supabase.from("mega_subjects").select("id, name").is("archived_at", null).order("id").range(from,to)),
    allRows((from,to)=>supabase.from("mini_subjects").select("id, name, mega_subject_id").is("archived_at", null).order("id").range(from,to)),
  ]);
  const activeMegaIds = new Set((megas ?? []).map((row) => row.id));
  const activeTopics = (topics ?? []).filter((row) => activeMegaIds.has(row.mega_subject_id));
  const activeIds = activeTopics.map((row) => row.id);
  if (topic && !activeIds.includes(topic)) redirect("/review");
  const scopedIds = topic ? [topic] : activeIds;
  const today = localDateInTimeZone(profile?.timezone ?? "UTC");

  let query = supabase.from("flashcards")
    .select("id, mini_subject_id, question, answer, version, due_on")
    .in("mini_subject_id", scopedIds).is("archived_at", null)
    .order("created_at").order("id");
  if (!practice) query = query.lte("due_on", today);
  const { data: cards, error: cardError } = scopedIds.length ? await allRows((from,to)=>query.range(from,to)) : { data: [], error: null };
  const currentTopic = activeTopics.find((row) => row.id === topic);
  const loadError = profileError || megaError || topicError || cardError;

  return <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-8 sm:px-8">
    <header className="flex items-center justify-between border-b border-zinc-200 pb-5">
      <Link className="text-sm font-semibold tracking-[0.2em] text-emerald-800" href="/">BACKROOM</Link>

    </header>
    <p className="mt-10 text-sm font-medium tracking-wide text-emerald-800">REVIEW SESSION</p>
    <h1 className="mt-2 text-4xl font-semibold">{currentTopic?.name ?? (practice ? "Practice all" : "Review due")}</h1>
    <p className="mb-6 mt-3 text-zinc-600">{practice ? "All active cards in creation order" : "Active cards due today or earlier"} · {today} · {profile?.timezone ?? "UTC"}</p>
    {loadError ? <p className="rounded-lg bg-red-50 p-4 text-red-800" role="alert">Your review queue could not be loaded. Refresh to try again.</p> : <ReviewSession userId={claims.claims.sub} scope={`${practice ? "practice" : "review"}:${topic ?? "all"}`} practice={practice} cards={(cards ?? []).map(({ id, question, answer, version, mini_subject_id }) => ({ id, question, answer, version, breadcrumb: `${(megas ?? []).find(g => g.id === activeTopics.find(t => t.id === mini_subject_id)?.mega_subject_id)?.name} / ${activeTopics.find(t => t.id === mini_subject_id)?.name}` }))}><Reminders /></ReviewSession>}
  </main>;
}
