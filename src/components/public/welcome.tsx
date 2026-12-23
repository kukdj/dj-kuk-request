"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, Loader2, Music2, PartyPopper, Share } from "lucide-react";
import type { Dict, Lang } from "@/lib/i18n";
import { pushSupport, sendSubscription } from "@/lib/guest-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

/**
 * Polls the event status: refreshes the page when the DJ opens/closes requests or a new song starts
 * playing, and reports how many more songs this device can request.
 */
export function useEventStatus(slug: string, accepting: boolean, nowPlayingId: string | null, guestToken: string | null) {
  const router = useRouter();
  const [quota, setQuota] = useState<{ left: number; max: number } | null>(null);
  useEffect(() => {
    let stopped = false;
    async function check() {
      if (document.visibilityState !== "visible") return;
      try {
        const q = guestToken ? `?g=${guestToken}` : "";
        const res = await fetch(`/api/events/${encodeURIComponent(slug)}${q}`, { cache: "no-store" });
        if (!res.ok || stopped) return;
        const data = (await res.json()) as { accepting?: boolean; nowPlaying?: string | null; left?: number; max?: number };
        if (typeof data.left === "number" && typeof data.max === "number") setQuota({ left: data.left, max: data.max });
        if ((typeof data.accepting === "boolean" && data.accepting !== accepting) || (data.nowPlaying ?? null) !== nowPlayingId) router.refresh();
      } catch {}
    }
    check();
    const id = setInterval(check, accepting ? 15_000 : 8_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("djkuk:quota", check);
    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("djkuk:quota", check);
    };
  }, [slug, accepting, nowPlayingId, guestToken, router]);
  return quota;
}

export type WatchState = "checking" | "idle" | "unsupported" | "ios-install" | "denied" | "on";
export type Watch = { state: WatchState; pending: boolean; error: string | null; enable: () => Promise<boolean> };

/**
 * Push notifications for a guest: `url` receives this phone's subscription.
 * If the guest already allowed notifications, the phone is registered again on every visit.
 */
export function usePush(url: string, enabled: boolean, lang: Lang, failedText: string): Watch {
  const [state, setState] = useState<WatchState>("checking");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const s = pushSupport();
    if (s === "ios-install" || s === "unsupported" || s === "denied") return setState(s);
    if (s === "ok") return setState("idle");
    sendSubscription(url, lang).then(() => setState("on"), () => setState("idle"));
  }, [url, enabled, lang]);

  async function enable() {
    setError(null);
    setPending(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "idle");
        return false;
      }
      await sendSubscription(url, lang);
      setState("on");
      return true;
    } catch {
      setError(failedText);
      return false;
    } finally {
      setPending(false);
    }
  }

  return { state, pending, error, enable };
}

/** Pop-up in the middle of the screen (+ vibration, + system notification if allowed) when requests open. */
export function OpenAlert({ tr, onStart, onClose, eventName }: { tr: Dict; onStart: () => void; onClose: () => void; eventName: string }) {
  useEffect(() => {
    try { navigator.vibrate?.([300, 120, 300, 120, 300]); } catch {}
    (async () => {
      try {
        if (!("Notification" in window) || Notification.permission !== "granted" || !("serviceWorker" in navigator)) return;
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.showNotification(tr.sysOpenTitle, {
          body: tr.sysOpenBody(eventName),
          tag: "requests-open",
          icon: "/icon-192.png",
          badge: "/badge-96.png",
          data: { url: window.location.pathname },
        });
      } catch {}
    })();
  }, [eventName, tr]);

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="center" className="items-center p-8 text-center">
        <div className="grid size-20 place-items-center rounded-full bg-emerald-400/15">
          <PartyPopper className="size-10 text-emerald-300" />
        </div>
        <SheetTitle className="mt-6 font-display text-3xl font-extrabold leading-tight">{tr.alertTitle}</SheetTitle>
        <SheetDescription className="mt-2 text-zinc-300">{tr.alertBody}</SheetDescription>
        <Button size="lg" onClick={onStart} className="mt-8 h-16 w-full bg-emerald-400 text-lg font-bold text-black hover:bg-emerald-300">
          <Music2 className="!size-5" /> {tr.requestSong}
        </Button>
        <button onClick={onClose} className="mt-4 text-sm text-zinc-400 hover:text-white">{tr.notNow}</button>
      </SheetContent>
    </Sheet>
  );
}

function IosSteps({ tr, action }: { tr: Dict; action: string }) {
  return (
    <ol className="space-y-2 text-left text-sm text-zinc-300">
      <li><span className="font-semibold text-white">1.</span> {tr.ios1} <Share className="inline size-4 align-text-bottom" /> <strong>{tr.ios1b}</strong>{tr.ios1c}</li>
      <li><span className="font-semibold text-white">2.</span> {tr.ios2} <strong>{tr.ios2b}</strong>.</li>
      <li><span className="font-semibold text-white">3.</span> {tr.ios3} <strong>DJ KUK</strong> {tr.ios3b} <strong>“{action}”</strong>.</li>
    </ol>
  );
}

/** Button + status for a push subscription. `onText`/`action` describe what the guest is subscribing to. */
export function NotifyMe({
  tr, watch, compact = false, action = tr.notifyMe, onText = tr.notifyOn, hint = tr.notifyHint,
}: { tr: Dict; watch: Watch; compact?: boolean; action?: string; onText?: string; hint?: string }) {
  const { state, pending, error, enable } = watch;
  if (state === "checking") return null;
  if (state === "on") {
    return <p className="flex items-center justify-center gap-2 text-sm text-emerald-300"><BellRing className="size-4 shrink-0" /> {onText}</p>;
  }
  if (state === "ios-install") {
    return compact
      ? <p className="text-sm text-zinc-400">{tr.notifyIosShort}</p>
      : <div className="space-y-3"><p className="text-sm text-zinc-400">{tr.notifyIosLong}</p><IosSteps tr={tr} action={action} /></div>;
  }
  if (state === "denied") return <p className="text-sm text-zinc-400">{tr.notifyDenied}</p>;
  if (state === "unsupported") return <p className="text-sm text-zinc-400">{tr.notifyUnsupported}</p>;
  return (
    <div className="space-y-2">
      <Button variant="outline" size={compact ? "sm" : "lg"} className="w-full" onClick={enable} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Bell />} {action}
      </Button>
      {!compact && <p className="text-xs text-zinc-500">{hint}</p>}
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
    </div>
  );
}

/** Pop-up shown once per visit while requests are closed, so nobody misses "Avisa-me quando abrir". */
export function NotifyPrompt({ tr, slug, watch }: { tr: Dict; slug: string; watch: Watch }) {
  const key = `djkuk:prompted:${slug}`;
  const [open, setOpen] = useState(false);
  const eligible = watch.state === "idle" || watch.state === "ios-install";

  useEffect(() => {
    if (!eligible) return;
    try { if (sessionStorage.getItem(key)) return; } catch {}
    const tm = setTimeout(() => setOpen(true), 1200);
    return () => clearTimeout(tm);
  }, [eligible, key]);

  function close() {
    try { sessionStorage.setItem(key, "1"); } catch {}
    setOpen(false);
  }

  return (
    <Sheet open={open && eligible} onOpenChange={(o) => { if (!o) close(); }}>
      <SheetContent side="center" className="items-center p-8 text-center">
        <div className="grid size-16 place-items-center rounded-full bg-white/5"><BellRing className="size-8" /></div>
        <SheetTitle className="mt-5 font-display text-2xl font-bold">{tr.promptTitle}</SheetTitle>
        <SheetDescription className="mt-2 text-zinc-300">{tr.promptBody}</SheetDescription>
        {watch.state === "ios-install" ? (
          <div className="mt-6 w-full"><IosSteps tr={tr} action={tr.notifyMe} /></div>
        ) : (
          <Button size="lg" className="mt-6 h-14 w-full text-base font-bold" disabled={watch.pending}
            onClick={async () => { if (await watch.enable()) close(); }}>
            {watch.pending ? <Loader2 className="animate-spin" /> : <Bell />} {tr.promptYes}
          </Button>
        )}
        {watch.error && <p className="mt-3 text-sm text-red-400" role="alert">{watch.error}</p>}
        <button onClick={close} className="mt-4 text-sm text-zinc-400 hover:text-white">{watch.state === "ios-install" ? tr.gotIt : tr.notNow}</button>
      </SheetContent>
    </Sheet>
  );
}

/** First screen a guest sees after scanning the QR code. */
export function Welcome({
  tr, watch, accepting, priceLabel, maxPerGuest, onStart,
}: { tr: Dict; watch: Watch; accepting: boolean; priceLabel: string; maxPerGuest: number; onStart: () => void }) {
  return (
    <div className="container animate-fade-up">
      <div className="glass mx-auto max-w-lg rounded-3xl p-6 text-center sm:p-8">
        {accepting ? (
          <>
            <p className="eyebrow">{tr.openEyebrow}</p>
            <p className="mt-3 text-zinc-300">{tr.openBody}</p>
            <Button size="lg" onClick={onStart} className="mt-6 h-16 w-full bg-emerald-400 text-lg font-bold text-black hover:bg-emerald-300">
              <Music2 className="!size-5" /> {tr.requestSong}
            </Button>
            <p className="mt-3 text-xs text-zinc-500">{tr.eachRequest(priceLabel)} · {tr.maxPerGuest(maxPerGuest)}</p>
          </>
        ) : (
          <>
            <p className="eyebrow">{tr.closedEyebrow}</p>
            <p className="mt-3 text-zinc-300">{tr.closedBody}</p>
            <Button size="lg" disabled className="mt-6 h-16 w-full text-lg font-bold">
              <Music2 className="!size-5" /> {tr.requestSong}
            </Button>
            <div className="mt-5"><NotifyMe tr={tr} watch={watch} /></div>
            <button onClick={onStart} className="mt-5 text-sm text-zinc-400 underline-offset-4 hover:text-white hover:underline">
              {tr.browseSongs}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** PT / EN switch for guest pages (remembered in a cookie). */
export function LangSwitch({ lang }: { lang: Lang }) {
  const router = useRouter();
  function set(next: Lang) {
    document.cookie = `lang=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    router.refresh();
  }
  return (
    <div className="flex rounded-full border border-white/10 p-0.5 text-[11px] font-semibold" role="group" aria-label="Idioma / Language">
      {(["pt", "en"] as const).map((l) => (
        <button key={l} onClick={() => set(l)} aria-pressed={lang === l}
          className={cn("rounded-full px-2 py-0.5 uppercase transition", lang === l ? "bg-white text-black" : "text-zinc-400 hover:text-white")}>
          {l}
        </button>
      ))}
    </div>
  );
}
