import Link from "next/link";
import { authenticate } from "../actions/auth";

export const instant = false;

type LoginPageProps = {
  searchParams: Promise<{ error?: string; message?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error, message } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-16">
      <Link className="text-sm font-semibold tracking-[0.2em] text-emerald-700" href="/">BACKROOM</Link>
      <h1 className="mt-8 text-4xl font-semibold tracking-tight">Your knowledge, kept close.</h1>
      <p className="mt-3 text-zinc-600">Sign in or create an account to start your private library.</p>

      {error && <p className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      {message && <p className="mt-6 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{message}</p>}

      <form action={authenticate} className="mt-8 space-y-4">
        <label className="block text-sm font-medium" htmlFor="email">Email</label>
        <input className="w-full rounded-lg border border-zinc-300 px-3 py-2.5" id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
        <label className="block text-sm font-medium" htmlFor="password">Password</label>
        <input className="w-full rounded-lg border border-zinc-300 px-3 py-2.5" id="password" name="password" type="password" autoComplete="current-password" minLength={8} maxLength={128} required />
        <div className="flex gap-3 pt-2">
          <button className="flex-1 rounded-lg bg-emerald-800 px-4 py-3 font-medium text-white hover:bg-emerald-900" name="mode" value="sign-in">Sign in</button>
          <button className="flex-1 rounded-lg border border-zinc-300 px-4 py-3 font-medium hover:bg-zinc-50" name="mode" value="sign-up">Create account</button>
        </div>
      </form>
    </main>
  );
}
