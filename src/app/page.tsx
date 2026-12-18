import Link from "next/link";
import { ArrowRight, CreditCard, ListMusic, QrCode } from "lucide-react";
import { Logo, Equalizer } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

const steps = [
  { icon: QrCode, title: "Scan", body: "Every event gets its own QR code. No app, no account." },
  { icon: ListMusic, title: "Pick", body: "Search the DJ's crate by title, artist or genre — or suggest a new track." },
  { icon: CreditCard, title: "Pay & follow", body: "Secure Stripe checkout, then watch your request go from review to played." },
];

export default function Home() {
  return (
    <main className="noise relative min-h-dvh overflow-hidden">
      <header className="container flex h-20 items-center justify-between">
        <Logo />
        <Button asChild variant="ghost" size="sm">
          <Link href="/admin">DJ login</Link>
        </Button>
      </header>

      <section className="container pb-24 pt-14 sm:pt-24">
        <div className="max-w-3xl animate-fade-up">
          <p className="eyebrow flex items-center gap-3"><Equalizer className="text-white" /> Live song requests</p>
          <h1 className="mt-6 font-display text-[clamp(2.6rem,8vw,5.5rem)] font-extrabold leading-[0.95] tracking-tight">
            Your song.<br />
            <span className="text-zinc-500">Next on the decks.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-zinc-400">
            DJ KUK REQUEST connects the crowd with the booth. Browse the set, request a track and follow it in real time.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/e/friday-night">Try the demo event <ArrowRight /></Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/admin">Open DJ dashboard</Link>
            </Button>
          </div>
        </div>

        <div className="relative mt-24 grid gap-4 sm:grid-cols-3">
          {steps.map(({ icon: Icon, title, body }, i) => (
            <div key={title} className="glass animate-fade-up rounded-2xl p-6" style={{ animationDelay: `${150 + i * 100}ms` }}>
              <div className="flex items-center justify-between">
                <Icon className="size-5" />
                <span className="font-display text-sm text-zinc-600">0{i + 1}</span>
              </div>
              <h2 className="mt-8 font-display text-xl font-semibold">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <div aria-hidden className="pointer-events-none absolute -right-48 top-24 hidden size-[560px] animate-spin-slow rounded-full border border-white/[0.04] lg:block">
        <div className="absolute inset-16 rounded-full border border-white/[0.04]" />
        <div className="absolute inset-32 rounded-full border border-white/[0.05]" />
        <div className="absolute inset-[45%] rounded-full bg-white/10" />
      </div>
    </main>
  );
}
