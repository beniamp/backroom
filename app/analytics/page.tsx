import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";

export const instant = false;

type Analytics = {
  today: string;
  first_day: string;
  daily: { date: string; reviews: number }[];
  topics: { mini_subject_id: string; reviews: number; remembered: number }[];
};

function dateOffset(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function intensity(reviews: number) {
  if (reviews === 0) return "bg-zinc-100";
  if (reviews < 3) return "bg-emerald-200";
  if (reviews < 6) return "bg-emerald-400";
  if (reviews < 10) return "bg-emerald-600";
  return "bg-emerald-800";
}

export default async function AnalyticsPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/login");

  const [{ data, error: analyticsError }, { data: megas, error: megaError }, { data: miniSubjects, error: miniError }] = await Promise.all([
    supabase.rpc("get_review_analytics"),
    supabase.from("mega_subjects").select("id, name").is("archived_at", null).limit(1000),
    supabase.from("mini_subjects").select("id, name, mega_subject_id").is("archived_at", null).order("name").limit(1000),
  ]);
  const {count:practiceCount,error:practiceError}=await supabase.from("practice_logs").select("id",{count:"exact",head:true}).is("undone_at",null);
  const analytics = data as Analytics | null;
  const loadError = analyticsError || megaError || miniError || !analytics;
  const activeMegaIds = new Set((megas ?? []).map((mega) => mega.id));
  const activeTopics = (miniSubjects ?? []).filter((topic) => activeMegaIds.has(topic.mega_subject_id));
  const megaNames = new Map((megas ?? []).map((mega) => [mega.id, mega.name]));
  const dailyCounts = new Map((analytics?.daily ?? []).map((row) => [row.date, row.reviews]));
  const topicStats = new Map((analytics?.topics ?? []).map((row) => [row.mini_subject_id, row]));
  const today = analytics?.today ?? new Date().toISOString().slice(0, 10);
  const firstDay = analytics?.first_day ?? dateOffset(today, -364);
  const heatmapDates = Array.from({ length: 365 }, (_, index) => dateOffset(firstDay, index));
  const heatmapOffset = new Date(`${firstDay}T00:00:00Z`).getUTCDay();
  const activityDates = Array.from({ length: 30 }, (_, index) => dateOffset(today, index - 29));
  const recentCounts = activityDates.map((date) => dailyCounts.get(date) ?? 0);
  const recentTotal = recentCounts.reduce((sum, count) => sum + count, 0);
  const maxActivity = Math.max(...recentCounts, 1);

  return <main className="mx-auto min-h-screen w-full max-w-6xl px-5 py-8 sm:px-8">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5">
      <Link className="text-sm font-semibold tracking-[0.2em] text-emerald-800" href="/">BACKROOM</Link>

    </header>
    <p className="mt-10 text-sm font-medium tracking-wide text-emerald-800">LEARNING ANALYTICS</p>
    <h1 className="mt-2 text-4xl font-semibold">Your review progress</h1>

    <p className="mt-4">{practiceError ? "Practice statistics unavailable" : `${practiceCount ?? 0} practice answers (all time)`}. Practice is excluded from all scheduled review charts below.</p>
    {loadError ? <p className="mt-6 rounded-lg bg-red-50 p-4 text-red-800" role="alert">Analytics could not be loaded. Refresh to try again.</p> : <>
      <section className="mt-8 rounded-xl border border-zinc-200 bg-white p-5 sm:p-7" aria-labelledby="activity-heading">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold" id="activity-heading">Daily reviews</h2>
            <p className="mt-1 text-sm text-zinc-600">Past 30 days · {recentTotal} reviews</p>
          </div>
          <p className="text-sm text-zinc-500">{activityDates[0]} — {today}</p>
        </div>
        <ol aria-label="Daily review counts for the past 30 days" className="mt-6 grid grid-cols-[repeat(30,minmax(0,1fr))] items-end gap-1 sm:gap-2">
          {activityDates.map((date, index) => {
            const count = recentCounts[index];
            return <li key={date} aria-label={`${date}: ${count} ${count === 1 ? "review" : "reviews"}`} title={`${date}: ${count} ${count === 1 ? "review" : "reviews"}`} className="flex h-32 flex-col items-center justify-end gap-2">
              <span className="sr-only">{count}</span>
              <span className={`w-full rounded-t-sm ${intensity(count)}`} style={{ height: `${Math.max(4, (count / maxActivity) * 100)}%` }} />
              {index % 5 === 0 || index === 29 ? <span className="text-[10px] text-zinc-500">{date.slice(8)}</span> : <span aria-hidden="true" className="h-[15px]" />}
            </li>;
          })}
        </ol>
        {!recentTotal && <p className="mt-4 text-sm text-zinc-600">No reviews in this period yet. Start a review session to see your activity.</p>}
      </section>

      <section className="mt-6 rounded-xl border border-zinc-200 bg-white p-5 sm:p-7" aria-labelledby="heatmap-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold" id="heatmap-heading">Review activity heatmap</h2>
            <p className="mt-1 text-sm text-zinc-600">Each square represents one day over the past year.</p>
          </div>
          <div aria-label="Review intensity: less to more" className="flex items-center gap-1 text-xs text-zinc-500">
            <span>Less</span><span className="h-3 w-3 rounded-sm bg-zinc-100" /><span className="h-3 w-3 rounded-sm bg-emerald-200" /><span className="h-3 w-3 rounded-sm bg-emerald-400" /><span className="h-3 w-3 rounded-sm bg-emerald-600" /><span className="h-3 w-3 rounded-sm bg-emerald-800" /><span>More</span>
          </div>
        </div>
        <div className="mt-5 flex gap-2 overflow-x-auto pb-2">
          <div className="grid shrink-0 grid-rows-7 gap-1 text-[10px] text-zinc-500" aria-hidden="true">
            <span>Sun</span><span></span><span>Tue</span><span></span><span>Thu</span><span></span><span>Sat</span>
          </div>
          <ol aria-label="Daily review activity over the past year" className="grid w-max grid-flow-col grid-rows-7 gap-1">
            {Array.from({ length: heatmapOffset }, (_, index) => <li aria-hidden="true" className="h-3 w-3" key={`pad-${index}`} />)}
            {heatmapDates.map((date) => {
              const count = dailyCounts.get(date) ?? 0;
              return <li key={date} aria-label={`${date}: ${count} ${count === 1 ? "review" : "reviews"}`} title={`${date}: ${count} ${count === 1 ? "review" : "reviews"}`} className={`h-3 w-3 rounded-sm ${intensity(count)}`} />;
            })}
          </ol>
        </div>
      </section>

      <section className="mt-6 pb-12" aria-labelledby="topics-heading">
        <div className="border-b border-zinc-200 pb-4">
          <h2 className="text-2xl font-semibold" id="topics-heading">Topic progress</h2>
          <p className="mt-1 text-sm text-zinc-600">Reviews and remembered rate for the past 30 days.</p>
        </div>
        {activeTopics.length ? <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {activeTopics.map((topic) => {
            const stats = topicStats.get(topic.id);
            const reviews = stats?.reviews ?? 0;
            const remembered = stats?.remembered ?? 0;
            const rate = reviews ? Math.round((remembered / reviews) * 100) : 0;
            return <li key={topic.id} className="rounded-xl border border-zinc-200 bg-white p-5">
              <h3 className="font-semibold">{topic.name}</h3>
              <p className="mt-1 text-sm text-zinc-500">{megaNames.get(topic.mega_subject_id)}</p>
              {reviews ? <>
                <div className="mt-4 flex justify-between gap-3 text-sm"><span>{reviews} {reviews === 1 ? "review" : "reviews"}</span><span>{rate}% remembered</span></div>
                <progress className="mt-2 h-2 w-full accent-emerald-800" max={100} value={rate} aria-label={`${topic.name}: ${rate}% remembered`} />
              </> : <p className="mt-4 text-sm text-zinc-600">No reviews in the past 30 days.</p>}
            </li>;
          })}
        </ul> : <p className="py-8 text-zinc-600">Add an active topic to see progress here.</p>}
      </section>
    </>}
  </main>;
}
