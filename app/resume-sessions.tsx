"use client";
import Link from "next/link";
import { useEffect,useState } from "react";
import { recoverSession } from "../lib/session.mjs";
export function ResumeSessions({userId}:{userId:string}) {
 const [sessions,setSessions]=useState<{scope:string;remaining:number}[]>([]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;const found=[];try {
 const prefix=`backroom:session:${userId}:`;
 for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(prefix))continue;
 try {const saved=recoverSession(localStorage.getItem(key),[]);if(saved.index<saved.cards.length)found.push({scope:key.slice(prefix.length),remaining:saved.cards.length-saved.index});}catch { /* Leave corrupt storage for the session recovery screen. */ }
 } setSessions(found);
 }catch { /* A fresh session will explain unavailable browser storage. */ }});return()=>{active=false;};},[userId]);
 return sessions.length ? <ul>{sessions.map(s=>{const [mode,topic]=s.scope.split(":");return <li key={s.scope}><Link className="underline" href={`/review?mode=${mode === "practice" ? "practice" : "review"}${topic!=="all" ? `&topic=${encodeURIComponent(topic)}` : ""}`}>Resume {mode} - {s.remaining} remaining</Link></li>;})}</ul>:null;
}
