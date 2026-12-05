import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { KnowledgeGraph } from "../knowledge-graph";

export const instant = false;

export default async function GraphPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/login");

  // shortcut: the app API caps graph inputs at 1,000 rows; add cursor pagination if a library can exceed that.
  const [megaResult, miniResult, relationshipResult] = await Promise.all([
    supabase.from("mega_subjects").select("id, name, color").is("archived_at", null).order("name").limit(1000),
    supabase.from("mini_subjects").select("id, name, mega_subject_id, color_override").is("archived_at", null).order("name").limit(1000),
    supabase.from("topic_relationships").select("id, source_mini_subject_id, target_mini_subject_id, relationship_type").order("created_at").limit(1000),
  ]);
  const loadError = megaResult.error || miniResult.error || relationshipResult.error;
  const megas = megaResult.data ?? [];
  const megaById = new Map(megas.map((mega) => [mega.id, mega]));
  const topics = (miniResult.data ?? []).flatMap((topic) => {
    const mega = megaById.get(topic.mega_subject_id);
    return mega ? [{ id: topic.id, name: topic.name, megaName: mega.name, color: topic.color_override ?? mega.color }] : [];
  });
  const topicIds = new Set(topics.map((topic) => topic.id));
  const relationships = (relationshipResult.data ?? [])
    .filter((edge) => topicIds.has(edge.source_mini_subject_id) && topicIds.has(edge.target_mini_subject_id))
    .map((edge) => ({ id: edge.id, source: edge.source_mini_subject_id, target: edge.target_mini_subject_id, type: edge.relationship_type }));

  return <main className="mx-auto min-h-screen w-full max-w-6xl px-5 py-8 sm:px-8">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5">
      <Link className="text-sm font-semibold tracking-[0.2em] text-emerald-800" href="/">BACKROOM</Link>
      <nav aria-label="Primary" className="flex flex-wrap gap-4 text-sm">
        <Link className="underline" href="/analytics">Analytics</Link>
        <Link className="underline" href="/history">History</Link>
        <Link className="underline" href="/">Library</Link>
      </nav>
    </header>
    <p className="mt-10 text-sm font-medium tracking-wide text-emerald-800">KNOWLEDGE GRAPH</p>
    <h1 className="mt-2 text-4xl font-semibold">Explore topic connections</h1>
    <p className="mt-3 max-w-2xl leading-7 text-zinc-600">Select a node to inspect its direct links. Use the page controls or follow a connection to explore larger libraries.</p>
    {loadError ? <p className="mt-6 rounded-lg bg-red-50 p-4 text-red-800" role="alert">The topic graph could not be loaded. Refresh to try again.</p> : topics.length ? <div className="mt-6"><KnowledgeGraph topics={topics} relationships={relationships} /></div> : <p className="mt-6 rounded-xl border border-zinc-200 bg-white p-6 text-zinc-600">Create active topics in your library to build the graph.</p>}
  </main>;
}
