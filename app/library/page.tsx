import { allRows } from "../../lib/all-rows";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "../actions/auth";
import {
  addRelationship,
  archiveMegaSubject,
  archiveMiniSubject,
  removeRelationship,
  saveMegaSubject,
  saveMiniSubject,
  restoreMegaSubject,
  restoreMiniSubject,
} from "../actions/library";
import { archiveFlashcard, restoreFlashcard, saveFlashcard } from "../actions/flashcards";
import { createClient } from "../../lib/supabase/server";
import { localDateInTimeZone } from "../../lib/local-date";
import { TimezoneSync } from "../timezone-sync";

export const instant = false;

type HomeProps = {
  searchParams: Promise<{ q?: string; error?: string }>;
};

type Flashcard = {
  id: string;
  mini_subject_id: string;
  question: string;
  answer: string;
  due_on: string;
  interval_days: number;
  recall_streak: number;
  archived_at: string | null;
};

export default async function Home({ searchParams }: HomeProps) {
  const { q, error: actionError } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  const errorMessage = typeof actionError === "string" ? actionError : null;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims) redirect("/login");


  const [megaResult, miniResult, relationshipResult] = await Promise.all([
    allRows((from,to)=>supabase.from("mega_subjects").select("id, name, color, archived_at").order("name").order("id").range(from,to)),
    allRows((from,to)=>supabase.from("mini_subjects").select("id, mega_subject_id, name, color_override, archived_at").order("name").order("id").range(from,to)),
    supabase.from("topic_relationships").select("id, source_mini_subject_id, target_mini_subject_id, relationship_type").order("created_at").limit(1000),
  ]);
  const loadError = megaResult.error || miniResult.error || relationshipResult.error;
  const allMegaSubjects = megaResult.data ?? [];
  const allMiniSubjects = miniResult.data ?? [];
  const megaSubjects = allMegaSubjects.filter((subject) => !subject.archived_at);
  const activeMegaIds = new Set(megaSubjects.map((subject) => subject.id));
  const miniSubjects = allMiniSubjects.filter((subject) => !subject.archived_at && activeMegaIds.has(subject.mega_subject_id));
  const archivedMegaSubjects = allMegaSubjects.filter((subject) => subject.archived_at);
  const archivedMiniSubjects = allMiniSubjects.filter((subject) => subject.archived_at);
  const relationships = relationshipResult.data ?? [];
  const miniSubjectIds = miniSubjects.map((subject) => subject.id);
  const activeMiniSubjectIds = new Set(miniSubjectIds);
  const [profileResult, flashcardResult] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", claims.claims.sub).maybeSingle(),
    miniSubjectIds.length
      ? allRows((from,to)=>supabase.from("flashcards").select("id, mini_subject_id, question, answer, due_on, interval_days, recall_streak, archived_at").order("due_on").order("id").range(from,to))
      : Promise.resolve({ data: [], error: null }),
  ]);
  const timeZone = profileResult.data?.timezone ?? "UTC";
  const today = localDateInTimeZone(timeZone);
  const allFlashcards = ((flashcardResult.data ?? []) as Flashcard[]).filter((card) => activeMiniSubjectIds.has(card.mini_subject_id));
  const activeFlashcards = allFlashcards.filter((card) => !card.archived_at);
  const archivedFlashcards = allFlashcards.filter((card) => card.archived_at);
  const cardsByTopic = new Map<string, Flashcard[]>();
  const archivedCardsByTopic = new Map<string, Flashcard[]>();
  for (const card of activeFlashcards) {
    const topicCards = cardsByTopic.get(card.mini_subject_id) ?? [];
    topicCards.push(card);
    cardsByTopic.set(card.mini_subject_id, topicCards);
  }
  for (const card of archivedFlashcards) {
    const topicCards = archivedCardsByTopic.get(card.mini_subject_id) ?? [];
    topicCards.push(card);
    archivedCardsByTopic.set(card.mini_subject_id, topicCards);
  }
  const megaById = new Map(allMegaSubjects.map((subject) => [subject.id, subject]));
  const miniById = new Map(miniSubjects.map((subject) => [subject.id, subject]));
  const matchingMegaIds = new Set(megaSubjects.filter((subject) => subject.name.toLowerCase().includes(query.toLowerCase())).map((subject) => subject.id));
  const visibleMiniSubjects = miniSubjects.filter((subject) =>
    !query || matchingMegaIds.has(subject.mega_subject_id) || subject.name.toLowerCase().includes(query.toLowerCase()) || (cardsByTopic.get(subject.id) ?? []).some(card => `${card.question} ${card.answer}`.toLowerCase().includes(query.toLowerCase())),
  );
  const visibleMegaIds = new Set([...matchingMegaIds, ...visibleMiniSubjects.map((subject) => subject.mega_subject_id)]);
  const visibleMegaSubjects = megaSubjects.filter((subject) => !query || visibleMegaIds.has(subject.id));
  const visibleMiniIds = new Set(visibleMiniSubjects.map((subject) => subject.id));
  const archivedMegaIds = new Set(archivedMegaSubjects.map((subject) => subject.id));
  const visibleArchivedMegas = archivedMegaSubjects.filter((subject) => !query || subject.name.toLowerCase().includes(query.toLowerCase()));
  const visibleArchivedMinis = archivedMiniSubjects.filter((subject) => {
    const parentName = megaById.get(subject.mega_subject_id)?.name ?? "";
    return !query || subject.name.toLowerCase().includes(query.toLowerCase()) || parentName.toLowerCase().includes(query.toLowerCase());
  });
  const visibleRelationships = relationships.filter((relationship) =>
    visibleMiniIds.has(relationship.source_mini_subject_id) && visibleMiniIds.has(relationship.target_mini_subject_id),
  );


  const dueFlashcardCount=activeFlashcards.filter(card=>card.due_on<=today).length;
  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-5 py-8 sm:px-8">
      <TimezoneSync timeZone={timeZone} />
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-zinc-200 pb-5">
        <Link className="text-sm font-semibold tracking-[0.2em] text-emerald-800" href="/">BACKROOM</Link>
        <div className="flex items-center gap-3 sm:gap-4">

          <span className="hidden text-sm text-zinc-500 sm:inline">{String(claims.claims.email ?? "")}</span>
          <form action={signOut}>
            <button className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-50">Sign out</button>
          </form>
        </div>
      </header>

      <section className="py-10 sm:py-14">
        <p className="text-sm font-medium tracking-wide text-emerald-800">YOUR LIBRARY</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">Make room for what you learn.</h1>
        <p className="mt-4 max-w-2xl leading-7 text-zinc-600">Group ideas into subjects, connect related topics, and find them again when you need them.</p>
        <p className="mt-4 text-sm text-zinc-600">{dueFlashcardCount} cards due · dates use {timeZone}</p>
      </section>

      {errorMessage && <p className="mb-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="alert">{errorMessage}</p>}
      {(loadError || profileResult.error || flashcardResult.error) && <p className="mb-6 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">Your library could not be loaded. Refresh to try again.</p>}

      <p className="mb-5"><Link className="underline" href="/graph">Explore knowledge graph</Link></p><section aria-label="Library tools" className="grid gap-5 lg:grid-cols-3">
        <details><summary className="cursor-pointer py-2">Subject actions</summary><form action={saveMegaSubject} className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Add a subject</h2>
          <label className="mt-4 block text-sm font-medium" htmlFor="new-mega-name">Name</label>
          <input className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2" id="new-mega-name" name="name" maxLength={100} required />
          <label className="mt-3 block text-sm font-medium" htmlFor="new-mega-color">Color</label>
          <input className="mt-1 h-10 w-16 cursor-pointer rounded border border-zinc-300" id="new-mega-color" name="color" type="color" defaultValue="#4f46e5" />
          <button className="mt-4 w-full rounded-lg bg-emerald-800 px-4 py-2.5 font-medium text-white hover:bg-emerald-900">Add subject</button>
        </form></details>

        <details><summary className="cursor-pointer py-2">Topic actions</summary><form action={saveMiniSubject} className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Add a topic</h2>
          {megaSubjects.length ? <>
            <label className="mt-4 block text-sm font-medium" htmlFor="new-mini-parent">Subject</label>
            <select className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2" id="new-mini-parent" name="mega_subject_id" required>
              {megaSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
            <label className="mt-3 block text-sm font-medium" htmlFor="new-mini-name">Name</label>
            <input className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2" id="new-mini-name" name="name" maxLength={100} required />
            <label className="mt-3 flex items-center gap-2 text-sm" htmlFor="new-mini-color-enabled">
              <input id="new-mini-color-enabled" name="use_color_override" type="checkbox" value="true" /> Use a custom color
            </label>
            <input className="mt-2 h-10 w-16 cursor-pointer rounded border border-zinc-300" aria-label="Custom topic color" id="new-mini-color" name="color_override" type="color" defaultValue="#4f46e5" />
            <button className="mt-4 w-full rounded-lg bg-emerald-800 px-4 py-2.5 font-medium text-white hover:bg-emerald-900">Add topic</button>
          </> : <p className="mt-4 text-sm leading-6 text-zinc-600">Add a subject first; topics live inside one.</p>}
        </form></details>

        <details><summary className="cursor-pointer py-2">Connect topics</summary><form action={addRelationship} className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Connect two topics</h2>
          {miniSubjects.length > 1 ? <>
            <label className="mt-4 block text-sm font-medium" htmlFor="link-first">First topic</label>
            <select className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2" id="link-first" name="first_mini_subject_id" required>
              {miniSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name} · {megaById.get(subject.mega_subject_id)?.name}</option>)}
            </select>
            <label className="mt-3 block text-sm font-medium" htmlFor="link-second">Second topic</label>
            <select className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2" id="link-second" name="second_mini_subject_id" required>
              {miniSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name} · {megaById.get(subject.mega_subject_id)?.name}</option>)}
            </select>
            <label className="mt-3 block text-sm font-medium" htmlFor="relationship-type">Relationship</label>
            <select className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2" id="relationship-type" name="relationship_type">
              <option value="related">Related</option>
              <option value="contrasts">Contrasts</option>
            </select>
            <button className="mt-4 w-full rounded-lg bg-emerald-800 px-4 py-2.5 font-medium text-white hover:bg-emerald-900">Add link</button>
          </> : <p className="mt-4 text-sm leading-6 text-zinc-600">Create at least two topics to connect topics.</p>}
        </form></details>
      </section>

      <section className="mt-10" aria-labelledby="topics-heading">
        <div className="flex flex-col gap-4 border-b border-zinc-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold" id="topics-heading">Subjects and topics</h2>
            <p className="mt-1 text-sm text-zinc-600">Edit a subject or archive it to remove it from this view.</p>
          </div>
          <form action="/library" className="flex w-full gap-2 sm:max-w-sm" role="search">
            <label className="sr-only" htmlFor="library-search">Search subjects and topics</label>
            <input className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-2" id="library-search" name="q" type="search" defaultValue={query} placeholder="Search your library" />
            <button className="rounded-lg border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-50">Search</button>
          </form>
        </div>

        {!loadError && visibleMegaSubjects.length === 0 && <p className="py-10 text-zinc-600">{query ? "No subjects or topics match that search." : "Your library is empty. Add a subject to get started."}</p>}

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {visibleMegaSubjects.map((subject) => {
            const children = visibleMiniSubjects.filter((mini) => mini.mega_subject_id === subject.id);

            return (
              <details open={Boolean(query)} className="rounded-xl border border-zinc-200 border-t-4 bg-white p-5" key={subject.id} style={{ borderTopColor: subject.color }}>
                <summary className="cursor-pointer text-xl font-semibold">{subject.name} ? {miniSubjects.filter(t=>t.mega_subject_id===subject.id).length} topics ? {activeFlashcards.filter(c=>children.some(t=>t.id===c.mini_subject_id)).length} cards ? {activeFlashcards.filter(c=>children.some(t=>t.id===c.mini_subject_id) && c.due_on<=today).length} due</summary>
                <details><summary>Add topic</summary><form action={saveMiniSubject}><input type="hidden" name="mega_subject_id" value={subject.id}/><label>Topic name <input name="name" required maxLength={100}/></label><button>Add topic</button></form></details>
                <details><summary className="cursor-pointer py-2">Subject actions</summary><form action={saveMegaSubject} className="flex items-end gap-3">
                  <input name="id" type="hidden" value={subject.id} />
                  <div className="min-w-0 flex-1">
                    <label className="block text-sm font-medium" htmlFor={`mega-name-${subject.id}`}>Subject</label>
                    <input className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-lg font-semibold" id={`mega-name-${subject.id}`} name="name" defaultValue={subject.name} maxLength={100} required />
                  </div>
                  <label className="sr-only" htmlFor={`mega-color-${subject.id}`}>Color for {subject.name}</label>
                  <input className="h-10 w-12 cursor-pointer rounded border border-zinc-300" id={`mega-color-${subject.id}`} name="color" type="color" defaultValue={subject.color} />
                  <button className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-50">Save</button>
                </form></details>

                <div className="mt-4 space-y-3">
                  {children.map((mini) => {
                    const topicCards = cardsByTopic.get(mini.id) ?? [];
                    const archivedTopicCards = archivedCardsByTopic.get(mini.id) ?? [];
                    const dueCount = topicCards.filter((card) => card.due_on <= today).length;

                    return <details open={Boolean(query)} className="rounded-lg bg-zinc-50 p-3" key={mini.id}><summary className="cursor-pointer font-semibold">{mini.name} ? {topicCards.length} cards ? {dueCount} due</summary><Link className="underline" href={`/review?mode=practice&topic=${mini.id}`}>Practice topic</Link>
                      <details><summary className="cursor-pointer py-2">Topic actions</summary><form action={saveMiniSubject} className="space-y-2">
                        <input name="id" type="hidden" value={mini.id} />
                        <label className="sr-only" htmlFor={`mini-name-${mini.id}`}>Topic name</label>
                        <input className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-medium" id={`mini-name-${mini.id}`} name="name" defaultValue={mini.name} maxLength={100} required />
                        <label className="sr-only" htmlFor={`mini-parent-${mini.id}`}>Parent subject</label>
                        <select className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm" id={`mini-parent-${mini.id}`} name="mega_subject_id" defaultValue={subject.id}>
                          {megaSubjects.map((parent) => <option key={parent.id} value={parent.id}>{parent.name}</option>)}
                        </select>
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-sm" htmlFor={`mini-color-enabled-${mini.id}`}>
                            <input id={`mini-color-enabled-${mini.id}`} name="use_color_override" type="checkbox" value="true" defaultChecked={Boolean(mini.color_override)} /> Custom color
                          </label>
                          <input className="h-9 w-12 cursor-pointer rounded border border-zinc-300" aria-label={`Custom color for ${mini.name}`} id={`mini-color-${mini.id}`} name="color_override" type="color" defaultValue={mini.color_override ?? subject.color} />
                          <button className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-white">Save topic</button>
                        </div>
                      </form></details>
                      <details className="mt-2 text-sm text-zinc-600">
                        <summary className="w-fit cursor-pointer">Archive topic</summary>
                        <form action={archiveMiniSubject} className="mt-2">
                          <input name="id" type="hidden" value={mini.id} />
                          <button className="rounded-lg border border-amber-300 px-3 py-2 font-medium text-amber-900 hover:bg-amber-50">Confirm archive</button>
                        </form>
                      </details>
                      <details className="mt-3 border-t border-zinc-200 pt-3">
                        <summary className="cursor-pointer text-sm font-medium">Flashcards ({topicCards.length}) · {dueCount} due</summary>
                        {dueCount > 0 && <Link className="mt-3 inline-block text-sm font-medium text-emerald-800 underline" href={`/review?topic=${mini.id}`}>Review this topic</Link>}
                        <details><summary className="cursor-pointer py-2">Add flashcard</summary><form action={saveFlashcard} className="mt-3 rounded-lg border border-zinc-200 bg-white p-3">
                          <input name="mini_subject_id" type="hidden" value={mini.id} />
                          <label className="block text-sm font-medium" htmlFor={`new-question-${mini.id}`}>Question</label>
                          <textarea className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2" id={`new-question-${mini.id}`} name="question" rows={2} maxLength={20000} required />
                          <label className="mt-3 block text-sm font-medium" htmlFor={`new-answer-${mini.id}`}>Answer</label>
                          <textarea className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2" id={`new-answer-${mini.id}`} name="answer" rows={3} maxLength={20000} required />
                          <button className="mt-3 rounded-lg bg-emerald-800 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-900">Add flashcard</button>
                        </form></details>

                        {topicCards.length ? <ul className="mt-3 space-y-3">
                          {topicCards.map((card) => {
                            const overdue = card.due_on < today;
                            const dueToday = card.due_on === today;
                            return <li id={`card-${card.id}`} className="rounded-lg border border-zinc-200 bg-white p-3" key={card.id}><h3 className="font-medium whitespace-pre-wrap">{card.question}</h3><p className="whitespace-pre-wrap">{card.answer}</p>
                              <details><summary className="cursor-pointer py-2">Flashcard actions</summary><form action={saveFlashcard}>
                                <input name="id" type="hidden" value={card.id} />
                                <input name="mini_subject_id" type="hidden" value={mini.id} />
                                <label className="block text-sm font-medium" htmlFor={`question-${card.id}`}>Question</label>
                                <textarea className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2" id={`question-${card.id}`} name="question" rows={2} defaultValue={card.question} maxLength={20000} required />
                                <label className="mt-3 block text-sm font-medium" htmlFor={`answer-${card.id}`}>Answer</label>
                                <textarea className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2" id={`answer-${card.id}`} name="answer" rows={3} defaultValue={card.answer} maxLength={20000} required />
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                  <span className={`text-sm font-medium ${overdue ? "text-amber-800" : dueToday ? "text-amber-700" : "text-emerald-800"}`}>
                                    {overdue ? `Overdue since ${card.due_on}` : dueToday ? "Due today" : `Due ${card.due_on}`}
                                  </span>
                                  <span className="text-xs text-zinc-500">Interval {card.interval_days} days · streak {card.recall_streak}</span>
                                  <button className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-50">Save card</button>
                                </div>
                              </form></details>
                              <details className="mt-2 text-sm text-zinc-600">
                                <summary className="w-fit cursor-pointer">Archive card</summary>
                                <form action={archiveFlashcard} className="mt-2">
                                  <input name="id" type="hidden" value={card.id} />
                                  <button className="rounded-lg border border-amber-300 px-3 py-2 font-medium text-amber-900 hover:bg-amber-50">Confirm archive</button>
                                </form>
                              </details>
                            </li>;
                          })}
                        </ul> : <p className="mt-3 text-sm text-zinc-600">No flashcards yet.</p>}

                        {archivedTopicCards.length > 0 && <details className="mt-3 text-sm">
                          <summary className="cursor-pointer">Archived flashcards ({archivedTopicCards.length})</summary>
                          <ul className="mt-2 space-y-2">
                            {archivedTopicCards.map((card) => <li className="flex items-center justify-between gap-3 rounded-lg bg-white p-3" key={card.id}>
                              <span className="line-clamp-2">{card.question}</span>
                              <form action={restoreFlashcard}>
                                <input name="id" type="hidden" value={card.id} />
                                <button className="rounded-lg border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50">Restore</button>
                              </form>
                            </li>)}
                          </ul>
                        </details>}
                      </details>
                    </details>;
                  })}
                  {!children.length && <p className="text-sm text-zinc-500">No topics match this search.</p>}
                </div>

                <details className="mt-4 text-sm text-zinc-600">
                  <summary className="w-fit cursor-pointer">Archive subject</summary>
                  <form action={archiveMegaSubject} className="mt-2">
                    <input name="id" type="hidden" value={subject.id} />
                    <button className="rounded-lg border border-amber-300 px-3 py-2 font-medium text-amber-900 hover:bg-amber-50">Confirm archive</button>
                  </form>
                </details>
              </details>
            );
          })}
        </div>
      </section>

      <section className="mt-10 pb-12" aria-labelledby="links-heading">
        <h2 className="border-b border-zinc-200 pb-4 text-2xl font-semibold" id="links-heading">Topic links</h2>
        {visibleRelationships.length ? <ul className="mt-4 divide-y divide-zinc-200">
          {visibleRelationships.map((relationship) => (
            <li className="flex items-center justify-between gap-4 py-3" key={relationship.id}>
              <p className="min-w-0 text-sm">
                <span className="font-medium">{miniById.get(relationship.source_mini_subject_id)?.name}</span>
                <span className="mx-2 text-zinc-500">{relationship.relationship_type}</span>
                <span className="font-medium">{miniById.get(relationship.target_mini_subject_id)?.name}</span>
              </p>
              <form action={removeRelationship}>
                <input name="id" type="hidden" value={relationship.id} />
                <button className="rounded-lg border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50" aria-label={`Remove link between ${miniById.get(relationship.source_mini_subject_id)?.name} and ${miniById.get(relationship.target_mini_subject_id)?.name}`}>Remove</button>
              </form>
            </li>
          ))}
        </ul> : <p className="py-5 text-sm text-zinc-600">No links{query ? " match this search" : " yet"}.</p>}
      </section>

      {(archivedMegaSubjects.length > 0 || archivedMiniSubjects.length > 0) && <details className="mb-12 rounded-xl border border-zinc-200 p-5">
        <summary className="cursor-pointer font-semibold">Archived items ({archivedMegaSubjects.length + archivedMiniSubjects.length})</summary>
        <div className="mt-5 grid gap-6 sm:grid-cols-2">
          <section aria-labelledby="archived-megas-heading">
            <h2 className="text-lg font-semibold" id="archived-megas-heading">Subjects</h2>
            {visibleArchivedMegas.length ? <ul className="mt-3 space-y-3">
              {visibleArchivedMegas.map((subject) => <li className="flex items-center justify-between gap-3" key={subject.id}>
                <span>{subject.name}</span>
                <form action={restoreMegaSubject}>
                  <input name="id" type="hidden" value={subject.id} />
                  <button className="rounded-lg border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50">Restore</button>
                </form>
              </li>)}
            </ul> : <p className="mt-3 text-sm text-zinc-600">No archived subjects match.</p>}
          </section>
          <section aria-labelledby="archived-minis-heading">
            <h2 className="text-lg font-semibold" id="archived-minis-heading">Topics</h2>
            {visibleArchivedMinis.length ? <ul className="mt-3 space-y-3">
              {visibleArchivedMinis.map((subject) => {
                const parent = megaById.get(subject.mega_subject_id);
                return <li className="flex items-center justify-between gap-3" key={subject.id}>
                  <span>{subject.name} <span className="text-sm text-zinc-500">· {parent?.name ?? "Unknown parent"}</span></span>
                  {parent && !archivedMegaIds.has(parent.id) ? <form action={restoreMiniSubject}>
                    <input name="id" type="hidden" value={subject.id} />
                    <button className="rounded-lg border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50">Restore</button>
                  </form> : <span className="text-xs text-zinc-500">Restore its subject first</span>}
                </li>;
              })}
            </ul> : <p className="mt-3 text-sm text-zinc-600">No archived topics match.</p>}
          </section>
        </div>
      </details>}
    </main>
  );
}
