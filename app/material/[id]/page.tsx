import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "../../../lib/supabase/server";
export const instant=false;
export default async function Material({params}:{params:Promise<{id:string}>}) {
 const {id}=await params; const db=await createClient(); const {data:c}=await db.from("flashcards").select("question,answer,mini_subject_id").eq("id",id).is("archived_at",null).maybeSingle(); if(!c) notFound();
 return <main className="mx-auto max-w-3xl space-y-6 p-6"><Link href="/">Today</Link><h1 className="text-2xl whitespace-pre-wrap">{c.question}</h1><p className="whitespace-pre-wrap">{c.answer}</p><Link href={`/review?mode=practice&topic=${c.mini_subject_id}`}>Practice this topic</Link></main>;
}
