import Link from "next/link";
import { createClient } from "../lib/supabase/server";
import { saveReminder,updateReminder } from "./actions/reminders";
export async function Reminders() {
 const db=await createClient(); const [{data:rows,error},{data:topics},{data:cards},{data:auth}]=await Promise.all([
 db.from("reminders").select("*").eq("status","pending").order("scheduled_at").limit(100),
 db.from("mini_subjects").select("id,name").is("archived_at",null), db.from("flashcards").select("id,question").is("archived_at",null),db.auth.getClaims()]);
 const {data:profile}=await db.from("profiles").select("timezone").eq("id",auth?.claims?.sub).single();
 return <section className="space-y-4"><h2 className="text-xl font-semibold">Reminders</h2><p className="text-sm text-zinc-600">In-app only. Check Today for pending reminders; no notifications are delivered while Backroom is closed.</p>
 {error && <p role="alert">Reminders could not be loaded.</p>}
 <ul className="space-y-4">{rows?.map(r=><li className="rounded border p-4" key={r.id}><p>{r.title}</p><p>{new Date(r.scheduled_at).toLocaleString("en-GB",{timeZone:r.timezone})} ? {r.timezone} ? {r.scheduled_at<=new Date().toISOString() ? "Due" : "Upcoming"}</p>
 <details><summary>Open material</summary>{r.flashcard_id ? <><p className="whitespace-pre-wrap">{cards?.find(c=>c.id===r.flashcard_id)?.question ?? "Card unavailable or archived"}</p><Link href={`/material/${r.flashcard_id}`}>View question and answer</Link></> : r.mini_subject_id ? <><p>{topics?.find(t=>t.id===r.mini_subject_id)?.name ?? "Topic unavailable"}</p><Link href={`/library?q=${encodeURIComponent(topics?.find(t=>t.id===r.mini_subject_id)?.name ?? "")}`}>View topic material</Link><Link href={`/review?mode=practice&topic=${r.mini_subject_id}`}>Practice topic</Link></> : <p>{r.title}</p>}</details>
 <form action={updateReminder}><input type="hidden" name="id" value={r.id}/><button name="operation" value="complete">Complete</button> ? <button name="operation" value="snooze">Snooze 1 hour</button></form></li>)}</ul>
 <details><summary>Add reminder</summary><form action={saveReminder} className="grid gap-3"><label>Reminder <input name="title" maxLength={500} required /></label><label>When <input type="datetime-local" name="time" required/></label><label>Timezone <input name="timezone" defaultValue={profile?.timezone ?? "UTC"} required/></label><label>Topic (optional) <select name="topic"><option value="">None</option>{topics?.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>Card (optional) <select name="card"><option value="">None</option>{cards?.map(c=><option key={c.id} value={c.id}>{c.question.slice(0,100)}</option>)}</select></label><button>Save reminder</button></form></details></section>;
}
