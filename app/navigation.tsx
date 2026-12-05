import Link from "next/link";
export function Navigation() {
 return <nav aria-label="Primary" className="mx-auto flex w-full max-w-6xl flex-wrap gap-6 border-b border-zinc-200 px-6 py-5 text-sm font-medium"><Link href="/">Today</Link><Link href="/library">Library</Link><Link href="/review">Review</Link><Link href="/history">Progress</Link></nav>;
}
