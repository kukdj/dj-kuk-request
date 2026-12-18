"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, Disc3, LayoutGrid, ListMusic, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";

const items = [
  { href: "/admin", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/admin/events", label: "Events", icon: CalendarDays },
  { href: "/admin/playlists", label: "Playlists", icon: ListMusic },
  { href: "/admin/songs", label: "Songs", icon: Disc3 },
];

export function AdminNav({ email }: { email: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const active = (href: string, exact?: boolean) => (exact ? pathname === href : pathname.startsWith(href));

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-white/5 bg-charcoal-900 p-5 lg:flex">
        <Link href="/admin"><Logo /></Link>
        <nav className="mt-10 space-y-1">
          {items.map(({ href, label, icon: Icon, exact }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                active(href, exact) ? "bg-white text-black" : "text-zinc-400 hover:bg-white/5 hover:text-white",
              )}
            >
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/5 pt-4">
          <Link href="/admin/account" className="block truncate text-xs text-zinc-500 hover:text-white">{email}</Link>
          <button onClick={signOut} className="mt-2 flex items-center gap-2 text-sm text-zinc-400 hover:text-white">
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </aside>

      {/* Mobile top bar + bottom tabs */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-white/5 bg-background/85 px-4 backdrop-blur-xl lg:hidden">
        <Link href="/admin"><Logo /></Link>
        <button onClick={signOut} aria-label="Sign out" className="rounded-full p-2 text-zinc-400 hover:bg-white/5"><LogOut className="size-4" /></button>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-white/5 bg-charcoal-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        {items.map(({ href, label, icon: Icon, exact }) => (
          <Link
            key={href}
            href={href}
            className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px]", active(href, exact) ? "text-white" : "text-zinc-500")}
          >
            <Icon className="size-5" /> {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
