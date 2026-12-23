"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, Loader2, Music2, PartyPopper, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Polls the event status and refreshes the page when the DJ opens or closes requests. */
export function useEventStatus(slug: string, accepting: boolean) {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    async function check() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/events/${encodeURIComponent(slug)}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { accepting?: boolean };
        if (!stopped && typeof data.accepting === "boolean" && data.accepting !== accepting) router.refresh();
      } catch {}
    }
    const id = setInterval(check, accepting ? 30_000 : 8_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [slug, accepting, router]);
}

/** Pop-up in the middle of the screen (+ vibration, + system notification if allowed) when requests open. */
export function OpenAlert({ onStart, onClose, eventName }: { onStart: () => void; onClose: () => void; eventName: string }) {
  useEffect(() => {
    try { navigator.vibrate?.([300, 120, 300, 120, 300]); } catch {}
    // Also show the phone's own pop-up when the guest allowed notifications (useful if the tab is in the background).
    (async () => {
      try {
        if (!("Notification" in window) || Notification.permission !== "granted" || !("serviceWorker" in navigator)) return;
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.showNotification("Já podes pedir músicas! 🎶", {
          body: `Os pedidos estão abertos em ${eventName}.`,
          tag: "requests-open",
          icon: "/icon-192.png",
          badge: "/badge-96.png",
          data: { url: window.location.pathname },
        });
      } catch {}
    })();
  }, [eventName]);

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="center" className="items-center p-8 text-center">
        <div className="grid size-20 place-items-center rounded-full bg-emerald-400/15">
          <PartyPopper className="size-10 text-emerald-300" />
        </div>
        <SheetTitle className="mt-6 font-display text-3xl font-extrabold leading-tight">Os pedidos estão abertos!</SheetTitle>
        <SheetDescription className="mt-2 text-zinc-300">Já podes pedir as tuas músicas ao DJ.</SheetDescription>
        <Button size="lg" onClick={onStart} className="mt-8 h-16 w-full bg-emerald-400 text-lg font-bold text-black hover:bg-emerald-300">
          <Music2 className="!size-5" /> Pedir música
        </Button>
        <button onClick={onClose} className="mt-4 text-sm text-zinc-400 hover:text-white">Agora não</button>
      </SheetContent>
    </Sheet>
  );
}

export type WatchState = "checking" | "idle" | "unsupported" | "ios-install" | "denied" | "on";
export type Watch = { state: WatchState; pending: boolean; error: string | null; enable: () => Promise<boolean> };

async function registerWatch(slug: string) {
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
    }));
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Não foi possível ativar o aviso");
}

/**
 * "Avisa-me quando abrir": push notification that reaches the guest even with the phone locked.
 * If the guest already allowed notifications, the phone is registered again on every visit while requests are closed.
 */
export function useWatch(slug: string, accepting: boolean): Watch {
  const [state, setState] = useState<WatchState>("checking");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (accepting) return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window) || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
      setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
      return;
    }
    if (Notification.permission === "denied") return setState("denied");
    if (Notification.permission !== "granted") return setState("idle");
    registerWatch(slug).then(() => setState("on"), () => setState("idle"));
  }, [slug, accepting]);

  async function enable() {
    setError(null);
    setPending(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "idle");
        return false;
      }
      await registerWatch(slug);
      setState("on");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível ativar o aviso");
      return false;
    } finally {
      setPending(false);
    }
  }

  return { state, pending, error, enable };
}

function IosSteps() {
  return (
    <ol className="space-y-2 text-left text-sm text-zinc-300">
      <li><span className="font-semibold text-white">1.</span> Toca em <Share className="inline size-4 align-text-bottom" /> <strong>Partilhar</strong>, em baixo no Safari.</li>
      <li><span className="font-semibold text-white">2.</span> Escolhe <strong>“Adicionar ao ecrã principal”</strong>.</li>
      <li><span className="font-semibold text-white">3.</span> Abre o <strong>DJ KUK</strong> a partir do novo ícone e toca em <strong>“Avisa-me quando abrir”</strong>.</li>
    </ol>
  );
}

export function NotifyMe({ watch, compact = false }: { watch: Watch; compact?: boolean }) {
  const { state, pending, error, enable } = watch;
  if (state === "checking") return null;
  if (state === "on") {
    return <p className="flex items-center justify-center gap-2 text-sm text-emerald-300"><BellRing className="size-4 shrink-0" /> Vais receber uma notificação quando o DJ abrir os pedidos, mesmo com o telemóvel bloqueado.</p>;
  }
  if (state === "ios-install") {
    return compact
      ? <p className="text-sm text-zinc-400">No iPhone, adiciona esta página ao ecrã principal para receberes o aviso com o telemóvel bloqueado.</p>
      : <div className="space-y-3"><p className="text-sm text-zinc-400">Para receberes o aviso com o iPhone bloqueado:</p><IosSteps /></div>;
  }
  if (state === "denied") {
    return <p className="text-sm text-zinc-400">As notificações estão bloqueadas neste navegador. Permite-as nas definições do site, ou mantém esta página aberta.</p>;
  }
  if (state === "unsupported") {
    return <p className="text-sm text-zinc-400">Mantém esta página aberta: avisamos-te aqui assim que o DJ abrir os pedidos.</p>;
  }
  return (
    <div className="space-y-2">
      <Button variant="outline" size={compact ? "sm" : "lg"} className="w-full" onClick={enable} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Bell />} Avisa-me quando abrir
      </Button>
      {!compact && <p className="text-xs text-zinc-500">Recebes uma notificação mesmo com o telemóvel bloqueado.</p>}
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
    </div>
  );
}

/** Pop-up shown once per visit while requests are closed, so nobody misses "Avisa-me quando abrir". */
export function NotifyPrompt({ slug, watch }: { slug: string; watch: Watch }) {
  const key = `djkuk:prompted:${slug}`;
  const [open, setOpen] = useState(false);
  const eligible = watch.state === "idle" || watch.state === "ios-install";

  useEffect(() => {
    if (!eligible) return;
    try { if (sessionStorage.getItem(key)) return; } catch {}
    const t = setTimeout(() => setOpen(true), 1200);
    return () => clearTimeout(t);
  }, [eligible, key]);

  function close() {
    try { sessionStorage.setItem(key, "1"); } catch {}
    setOpen(false);
  }

  return (
    <Sheet open={open && eligible} onOpenChange={(o) => { if (!o) close(); }}>
      <SheetContent side="center" className="items-center p-8 text-center">
        <div className="grid size-16 place-items-center rounded-full bg-white/5"><BellRing className="size-8" /></div>
        <SheetTitle className="mt-5 font-display text-2xl font-bold">Queres ser avisado?</SheetTitle>
        <SheetDescription className="mt-2 text-zinc-300">
          Os pedidos ainda não abriram. Avisamos-te com uma notificação no telemóvel, mesmo bloqueado, assim que o DJ abrir.
        </SheetDescription>
        {watch.state === "ios-install" ? (
          <div className="mt-6 w-full"><IosSteps /></div>
        ) : (
          <Button size="lg" className="mt-6 h-14 w-full text-base font-bold" disabled={watch.pending}
            onClick={async () => { if (await watch.enable()) close(); }}>
            {watch.pending ? <Loader2 className="animate-spin" /> : <Bell />} Sim, avisa-me
          </Button>
        )}
        {watch.error && <p className="mt-3 text-sm text-red-400" role="alert">{watch.error}</p>}
        <button onClick={close} className="mt-4 text-sm text-zinc-400 hover:text-white">{watch.state === "ios-install" ? "Percebi" : "Agora não"}</button>
      </SheetContent>
    </Sheet>
  );
}

/** First screen a guest sees after scanning the QR code. */
export function Welcome({
  watch,
  accepting,
  priceLabel,
  onStart,
}: {
  watch: Watch;
  accepting: boolean;
  priceLabel: string;
  onStart: () => void;
}) {
  return (
    <div className="container animate-fade-up">
      <div className="glass mx-auto max-w-lg rounded-3xl p-6 text-center sm:p-8">
        {accepting ? (
          <>
            <p className="eyebrow">Os pedidos estão abertos</p>
            <p className="mt-3 text-zinc-300">Escolhe as tuas músicas, paga em segundos e segue o estado do teu pedido.</p>
            <Button size="lg" onClick={onStart} className="mt-6 h-16 w-full bg-emerald-400 text-lg font-bold text-black hover:bg-emerald-300">
              <Music2 className="!size-5" /> Pedir música
            </Button>
            <p className="mt-3 text-xs text-zinc-500">Cada pedido: {priceLabel}</p>
          </>
        ) : (
          <>
            <p className="eyebrow">Os pedidos ainda não abriram</p>
            <p className="mt-3 text-zinc-300">O DJ vai abrir os pedidos em breve.</p>
            <Button size="lg" disabled className="mt-6 h-16 w-full text-lg font-bold">
              <Music2 className="!size-5" /> Pedir música
            </Button>
            <div className="mt-5"><NotifyMe watch={watch} /></div>
            <button onClick={onStart} className="mt-5 text-sm text-zinc-400 underline-offset-4 hover:text-white hover:underline">
              Ver as músicas disponíveis
            </button>
          </>
        )}
      </div>
    </div>
  );
}
