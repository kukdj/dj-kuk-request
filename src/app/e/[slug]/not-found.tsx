import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="noise grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <Logo className="justify-center" />
        <h1 className="mt-10 font-display text-3xl font-bold">This event isn’t live</h1>
        <p className="mt-3 text-zinc-400">The link may be old, or the DJ hasn’t opened requests yet.</p>
        <Button asChild variant="outline" className="mt-8"><Link href="/">Back home</Link></Button>
      </div>
    </main>
  );
}
