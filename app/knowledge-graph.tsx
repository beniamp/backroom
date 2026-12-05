"use client";

import { useState } from "react";
import { graphPageFor } from "../lib/graph-layout.mjs";

type Topic = { id: string; name: string; megaName: string; color: string };
type Relationship = { id: string; source: string; target: string; type: string };
function displayName(name: string) {
  return name.length > 18 ? `${name.slice(0, 17)}…` : name;
}

export function KnowledgeGraph({ topics, relationships }: { topics: Topic[]; relationships: Relationship[] }) {
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const layout = graphPageFor(topics, page);
  const { page: currentPage, pageCount, start, topics: pageTopics, points, pages: positions } = layout;
  const pageRelationships = relationships.filter((edge) => points.has(edge.source) && points.has(edge.target));
  const selectedTopic = topics.find((topic) => topic.id === selectedId);
  const connected = selectedTopic ? relationships.flatMap((edge) => {
    const neighborId = edge.source === selectedTopic.id ? edge.target : edge.target === selectedTopic.id ? edge.source : null;
    const neighbor = neighborId ? topics.find((topic) => topic.id === neighborId) : null;
    return neighbor ? [{ topic: neighbor, type: edge.type }] : [];
  }) : [];

  function chooseTopic(id: string) {
    setPage(positions.get(id) ?? 0);
    setSelectedId(id);
  }

  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-zinc-600">{topics.length} topics · {relationships.length} links · color follows the parent subject</p>
      {pageCount > 1 && <nav aria-label="Graph pages" className="flex items-center gap-3">
        <button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm disabled:opacity-50" disabled={currentPage === 0} onClick={() => { setPage((value) => value - 1); setSelectedId(null); }}>Previous</button>
        <span className="text-sm" aria-live="polite">Page {currentPage + 1} of {pageCount}</span>
        <button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm disabled:opacity-50" disabled={currentPage + 1 >= pageCount} onClick={() => { setPage((value) => value + 1); setSelectedId(null); }}>Next</button>
      </nav>}
    </div>

    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white p-2 sm:p-4">
      <svg role="group" aria-label="Topic relationship graph. Select a topic node to see its connections." viewBox={`0 0 900 ${layout.height}`} className="h-auto min-w-[760px] w-full">
        {pageRelationships.map((edge) => {
          const source = points.get(edge.source)!;
          const target = points.get(edge.target)!;
          return <line key={edge.id} x1={source.x} y1={source.y} x2={target.x} y2={target.y} stroke="#a1a1aa" strokeWidth="2" />;
        })}
        {pageTopics.map((topic, index) => {
          const point = points.get(topic.id)!;
          const selected = selectedId === topic.id;
          return <g key={topic.id} role="button" tabIndex={0} aria-pressed={selected} aria-label={`Select ${topic.name}, in ${topic.megaName}`} className="cursor-pointer"
            onClick={() => setSelectedId(topic.id)}
            onFocus={() => setFocusedId(topic.id)}
            onBlur={() => setFocusedId(null)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(topic.id); }
            }}>
            <title>{topic.name} · {topic.megaName}</title>
            <circle cx={point.x} cy={point.y} r="23" fill={topic.color} stroke={selected || focusedId === topic.id ? "#111827" : "white"} strokeWidth={selected || focusedId === topic.id ? 4 : 2} />
            <text x={point.x} y={point.y + 43} textAnchor="middle" className="fill-zinc-800 text-[12px]">{displayName(topic.name)}</text>
            <text x={point.x} y={point.y + 59} textAnchor="middle" className="fill-zinc-500 text-[10px]">{index + start + 1}</text>
          </g>;
        })}
      </svg>
    </div>

    {selectedTopic ? <section className="mt-5 rounded-xl border border-zinc-200 bg-white p-5" aria-labelledby="selected-topic-heading" aria-live="polite">
      <h2 className="text-xl font-semibold" id="selected-topic-heading">{selectedTopic.name}</h2>
      <p className="mt-1 text-sm text-zinc-500">{selectedTopic.megaName}</p>
      <h3 className="mt-4 text-sm font-semibold uppercase tracking-wide text-emerald-800">Direct connections</h3>
      {connected.length ? <ul className="mt-2 divide-y divide-zinc-200">
        {connected.map(({ topic, type }) => <li key={`${topic.id}-${type}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <span><span className="font-medium">{type}</span> · {topic.name} <span className="text-sm text-zinc-500">({topic.megaName})</span></span>
          {positions.get(topic.id) !== page ? <button type="button" className="text-sm font-medium text-emerald-800 underline" onClick={() => chooseTopic(topic.id)}>Show this topic</button> : <button type="button" className="text-sm font-medium text-emerald-800 underline" onClick={() => setSelectedId(topic.id)}>Select</button>}
        </li>)}
      </ul> : <p className="mt-2 text-sm text-zinc-600">No direct connections yet.</p>}
    </section> : <p className="mt-4 text-sm text-zinc-600">Select a topic node to inspect its connections.</p>}
  </>;
}
