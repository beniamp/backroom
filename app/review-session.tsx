"use client";
import { recoverSession } from "../lib/session.mjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, startTransition } from "react";
import { gradeFlashcard, undoGrade } from "./actions/review";
type Card = { id: string; question: string; answer: string; version: number; breadcrumb: string };
type Session = { cards: Card[]; index: number; paused: boolean; request: string | null; pendingResult?: "remembered" | "forgot"; results: ("remembered" | "forgot" | "skipped")[]; last: { request: string; index: number } | null; retry: boolean };
export function ReviewSession({cards, userId, scope, practice, children}: {cards: Card[]; userId: string; scope: string; practice: boolean; children?: React.ReactNode}) {
 const router=useRouter();
 const key = `backroom:session:${userId}:${scope}`;
 const [session,setSession] = useState<Session | null>(null);
 const [revealed,setRevealed] = useState(false);
 const [error,setError] = useState("");
 const [saving,setSaving] = useState(false);
 const lock = useRef(false);
 const complete=Boolean(session && session.index===session.cards.length);
 useEffect(()=>{if(complete) router.refresh();},[complete,router]);
 useEffect(()=>{ let active=true;
 // Load browser-only storage after hydration; server props must not replace a saved queue.
 queueMicrotask(()=>{ if(!active)return; try { const saved=localStorage.getItem(key); const recovered=recoverSession(saved,cards); localStorage.setItem(key,JSON.stringify(recovered)); setSession(recovered);
 } catch { setError("Session recovery unavailable. Enable browser storage to review safely."); } }); return ()=>{active=false;}; },[key,cards]);
 function persist(next: Session) { localStorage.setItem(key,JSON.stringify(next)); setSession(next); }
 async function grade(result: "remembered" | "forgot") {
 if (!session || lock.current) return;
 if(session.pendingResult && session.pendingResult!==result) {setError("Retry the original result to confirm the pending save.");return;} lock.current=true; setSaving(true); setError("");
 try {
 const request=session.request ?? crypto.randomUUID(); const pending={...session,request,pendingResult:result}; persist(pending);
 const card=pending.cards[pending.index];
 const response=await gradeFlashcard(card.id,card.version,result,request,practice || pending.retry);
 if (response.error) {if(response.stale) persist({...pending,request:null,pendingResult:undefined});setError(response.error+" Skip this card or retry with the same result."); return;}
 persist({...pending,cards:pending.cards.map((c,i)=>i===pending.index && !practice && !pending.retry ? {...c,version:c.version+1}:c),index:pending.index+1,request:null,pendingResult:undefined,results:[...pending.results,result],last: {request,index:pending.index}}); setRevealed(false);
 } catch {setError("Could not save. Retry the same result; saved requests are protected against duplicates.");}
 finally {lock.current=false;setSaving(false);}
 }
 async function undo() {
 if (!session?.last || lock.current) return; lock.current=true;setSaving(true);
 try { const response=await undoGrade(session.last.request, practice || session.retry); if(response.error) {setError(response.error);return;}
 const updated=session.cards.map((c,i)=>i===session.last!.index ? {...c,version:practice || session.retry ? c.version : response.version!}:c);
 persist({...session,cards:updated,index:session.last.index,results:session.results.slice(0,session.last.index),last:null,request:null});setRevealed(false);
 } catch {setError("Undo could not be confirmed. Retry undo.");} finally {lock.current=false;setSaving(false);}
 }
 if(!session) return <div role="status">{error || "Loading session..."}{error && <button onClick={()=>{localStorage.removeItem(key);location.reload();}}>Discard unreadable saved session</button>}</div>;
 const card=session.cards[session.index];
 return <section className="space-y-5 rounded-xl border p-6" aria-busy={saving}>
 <p>{practice || session.retry ? "Practice (schedule unchanged)" : "Scheduled review"} | {session.index} / {session.cards.length} completed</p>
 {error && <p role="alert" className="text-red-700">{error}</p>}
 {session.last && !session.request && <button disabled={saving} onClick={()=>startTransition(()=>void undo())}>Undo last grade</button>}
 {!card ? <><h2 className="text-xl font-semibold">Session complete</h2><p>{session.results.filter(r=>r==="remembered").length} remembered | {session.results.filter(r=>r==="forgot").length} missed | {session.results.filter(r=>r==="skipped").length} skipped</p>
 {session.results.includes("forgot") && <button onClick={()=>persist({cards:session.cards.filter((_,i)=>session.results[i]==="forgot"),index:0,paused:false,request:null,results:[],last:null,retry:true})}>Practice missed cards (schedule unchanged)</button>}
 {children}<p><Link href="/">Today</Link></p><button onClick={()=>{localStorage.removeItem(key);location.reload();}}>Start a new session</button></> : <>
 <button disabled={saving} onClick={()=>persist({...session,paused:!session.paused})}>{session.paused ? "Resume" : "Pause"}</button>
 {session.paused ? <p>Paused. Your place is saved on this browser.</p> : <><p className="text-sm text-zinc-600">{card.breadcrumb}</p><h2 className="whitespace-pre-wrap text-2xl font-semibold">{card.question}</h2>
 {revealed ? <><p className="whitespace-pre-wrap">{card.answer}</p><div className="flex gap-6"><button disabled={saving} onClick={()=>startTransition(()=>void grade("forgot"))}>Forgot</button><button disabled={saving} onClick={()=>startTransition(()=>void grade("remembered"))}>Remembered</button></div></> : <button onClick={()=>setRevealed(true)}>Reveal answer</button>}
 <button disabled={saving || Boolean(session.request)} onClick={()=>{persist({...session,index:session.index+1,results:[...session.results,"skipped"],last:null});setRevealed(false);}}>Skip</button></>}
 </>}
 </section>;
}
