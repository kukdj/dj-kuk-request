"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, Loader2, Music2, PartyPopper, X } from "lucide-react";
import { Button } from "@/components/ui/button";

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

/** Big banner + vibration when requests open while the guest is on the page. */
export function OpenAlert({ onStart, onClose }: { onStart: () => void; onClose: () => void }) {
  useEffect(() => {
    try { navigator.vibrate?.([200, 100, 200]); } catch {}
  }, []);
  return (
    <div className="fixed inset-x-0 top-0 z-50 p-4 pt-[max(1rem,env(safe-area-inset-top))]" role="alert">
      <div className="mx-auto flex max-w-lg animate-fade-up items-center gap-4 rounded-2xl bg-emerald-400 p-4 text-black shadow-[0_20px_60px_-10px_rgba(52,211,153,0.6)]">
        <PartyPopper className="size-7 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-bold leading-tight">Os pedidos estão abertos!</p>
          <p className="text-sm">Já podes pedir as tuas músicas.</p>
        </div>
        <Button size="sm" className="bg-black text-white hover:bg-black/80" onClick={onStart}>Pedir</Button>
        <button aria-label="Fechar aviso" className="p-1 opacity-70 hover:opacity-100" onClick={onClose}><X className="size-4" /></button>
      </div>
    </div>
  );
}

type NotifyState = "idle" | "unsupported" | "ios-install" | "denied" | "on";

function NotifyMe({ slug }: { slug: string }) {
  const [state, setState] = useState<NotifyState>("idle");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window) || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
      setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
    } else if (Notification.permission === "denied") setState("denied");
    else if (localStorage.getItem(`djkuk:watch:${slug}`)) setState("on");
  }, [slug]);

  async function enable() {
    setError(null);
    setPending(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setState(permission === "denied" ? "denied" : "idle");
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
      localStorage.setItem(`djkuk:watch:${slug}`, "1");
      setState("on");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível ativar o aviso");
    } finally {
      setPending(false);
    }
  }

  if (state === "on") {
    return <p className="flex items-center justify-center gap-2 text-sm text-emerald-300"><BellRing className="size-4" /> Vais receber um aviso quando o DJ abrir os pedidos.</p>;
  }
  if (state === "ios-install") {
    return <p className="text-sm text-zinc-400">Mantém esta página aberta: avisamos-te aqui assim que abrir. No iPhone também podes tocar em Partilhar → “Adicionar ao ecrã principal” para receberes notificações.</p>;
  }
  if (state === "unsupported" || state === "denied") {
    return <p className="text-sm text-zinc-400">Mantém esta página aberta: avisamos-te aqui assim que o DJ abrir os pedidos.</p>;
  }
  return (
    <div className="space-y-2">
      <Button variant="outline" size="lg" className="w-full" onClick={enable} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Bell />} Avisa-me quando abrir
      </Button>
      <p className="text-xs text-zinc-500">Ou mantém esta página aberta: o aviso aparece aqui também.</p>
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
    </div>
  );
}

/** First screen a guest sees after scanning the QR code. */
export function Welcome({
  slug,
  accepting,
  priceLabel,
  onStart,
}: {
  slug: string;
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
            <div className="mt-5"><NotifyMe slug={slug} /></div>
            <button onClick={onStart} className="mt-5 text-sm text-zinc-400 underline-offset-4 hover:text-white hover:underline">
              Ver as músicas disponíveis
            </button>
          </>
        )}
      </div>
    </div>
  );
}
