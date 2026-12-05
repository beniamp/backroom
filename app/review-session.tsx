"use client";

import { useEffect, useRef, useState } from "react";
import { gradeFlashcard } from "./actions/review";

type Card = { id: string; question: string; answer: string; version: number };

export function ReviewSession({ cards }: { cards: Card[] }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const requestId = useRef<string | null>(null);
  const questionRef = useRef<HTMLHeadingElement>(null);
  const card = cards[index];

  useEffect(() => {
    if (index > 0) questionRef.current?.focus();
  }, [index]);

  async function grade(result: "remembered" | "forgotten") {
    if (!card || saving) return;
    setSaving(true);
    setError("");
    requestId.current ??= crypto.randomUUID();
    try {
      const response = await gradeFlashcard(card.id, card.version, result === "remembered" ? "remembered" : "forgot", requestId.current);
      if (response.error) { setError(response.error); return; }
      requestId.current = null;
      setRevealed(false);
      setIndex((value) => value + 1);
    } catch {
      setError("Could not save your review. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!card) return <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-emerald-950">You’re all caught up.</p>;
  return <section className="rounded-xl border border-zinc-200 bg-white p-6 sm:p-8" aria-label="Review card" aria-busy={saving}>
    <p className="text-sm text-zinc-500" aria-live="polite" aria-atomic="true">Card {index + 1} of {cards.length}</p>
    <h2 ref={questionRef} tabIndex={-1} aria-live="polite" className="mt-5 whitespace-pre-wrap text-2xl font-semibold">{card.question}</h2>
    {revealed ? <div className="mt-6 border-t border-zinc-200 pt-5" aria-live="polite">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-emerald-800">Answer</h3>
      <p className="mt-2 whitespace-pre-wrap leading-7">{card.answer}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button disabled={saving} onClick={() => grade("forgotten")} className="rounded-lg border border-amber-300 px-4 py-3 font-medium text-amber-900 hover:bg-amber-50 disabled:opacity-50">Forgot</button>
        <button disabled={saving} onClick={() => grade("remembered")} className="rounded-lg bg-emerald-800 px-4 py-3 font-medium text-white hover:bg-emerald-900 disabled:opacity-50">Remembered</button>
      </div>
      {saving && <p className="mt-3 text-sm text-zinc-600" role="status">Saving review…</p>}
    </div> : <button onClick={() => setRevealed(true)} className="mt-6 rounded-lg bg-emerald-800 px-4 py-3 font-medium text-white hover:bg-emerald-900">Reveal answer</button>}
    {error && <p className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
  </section>;
}
