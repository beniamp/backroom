"use client";

export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-6 py-16">
    <h1 className="text-3xl font-semibold">This page couldn’t load.</h1>
    <p className="mt-3 text-zinc-600">Your data is safe. Refresh the page or try again.</p>
    <button className="mt-6 w-fit rounded-lg bg-emerald-800 px-4 py-3 font-medium text-white hover:bg-emerald-900" onClick={retry}>Try again</button>
  </main>;
}
