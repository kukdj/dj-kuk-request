import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { LoginForm } from "@/components/admin/login-form";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "DJ login", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const safeNext = next && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
  return (
    <main className="noise grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm animate-fade-up">
        <Logo />
        <h1 className="mt-10 font-display text-3xl font-bold tracking-tight">Welcome back</h1>
        <p className="mt-2 text-sm text-zinc-400">Sign in to run your events and queue.</p>
        {error === "link" && (
          <p className="mt-6 rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-sm text-red-200">That link is invalid or has expired.</p>
        )}
        {isSupabaseConfigured() ? (
          <LoginForm next={safeNext} />
        ) : (
          <p className="mt-8 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200">
            Supabase isn’t configured. Add your keys to <code>.env.local</code> (see README).
          </p>
        )}
      </div>
    </main>
  );
}
