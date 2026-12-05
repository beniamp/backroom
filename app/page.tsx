import { ResumeSessions } from "./resume-sessions";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../lib/supabase/server";
import { localDateInTimeZone } from "../lib/local-date";
import { Reminders } from "./reminders";
export const instant = false;
export default async function Today({searchParams}:{searchParams:Promise<{reminderError?:string}>}) {
 const {reminderError}=await searchParams;
 const db=await createClient(); const {data:auth}=await db.auth.getClaims(); if(!auth?.claims?.sub) redirect("/login");
 const {data:profile}=await db.from("profiles").select("timezone").eq("id",auth.claims.sub).single();
 const today=localDateInTimeZone(profile?.timezone ?? "UTC");
 const {count,error}=await db.from("flashcards").select("id, mini_subjects!inner(archived_at, mega_subjects!inner(archived_at))",{count:"exact",head:true}).is("archived_at",null).is("mini_subjects.archived_at",null).is("mini_subjects.mega_subjects.archived_at",null).lte("due_on",today);
 return <main className="mx-auto max-w-3xl space-y-8 p-6"><h1 className="text-3xl font-semibold">Today</h1>{error ? <p role="alert">Could not load due cards.</p> : <p><Link className="underline" href="/review">Start / resume review ? {count ?? 0} due</Link></p>}<p><Link className="underline" href="/review?mode=practice">Practice all</Link> ? <Link className="underline" href="/library">Continue learning</Link></p>{reminderError && <p role="alert">{reminderError}</p>}<ResumeSessions userId={auth.claims.sub}/><Reminders /></main>;
}
