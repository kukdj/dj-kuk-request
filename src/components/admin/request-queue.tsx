"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Disc3, Lightbulb, Loader2, RotateCcw, Undo2, X, Zap } from "lucide-react";
import { setRequestStatus } from "@/lib/actions/events";
import type { RequestRow, RequestStatus } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";
import { genreLabel } from "@/lib/genres";
import { Artwork } from "@/components/artwork";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PaymentBadge, RequestBadge } from "@/components/status-badge";

const TABS: { key: RequestStatus; label: string }[] = [
  { key: "pending", label: "Por decidir" },
  { key: "approved", label: "A seguir" },
  { key: "played", label: "Tocadas" },
  { key: "rejected", label: "Recusadas" },
];

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.18].forEach((t, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = i ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.17);
    });
  } catch {}
}

export function RequestQueue({ requests, currency }: { requests: RequestRow[]; currency: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<RequestStatus>("pending");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReject, setConfirmReject] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [optimistic, apply] = useOptimistic(requests, (state, u: { id: string; status: RequestStatus }) =>
    state.map((r) => (r.id === u.id ? { ...r, status: u.status } : r)),
  );

  // Alert with a sound when new pending requests arrive while the page is open.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const pendingIds = requests.filter((r) => r.status === "pending").map((r) => r.id);
    if (seen.current && pendingIds.some((id) => !seen.current!.has(id))) beep();
    seen.current = new Set([...(seen.current ?? []), ...pendingIds]);
  }, [requests]);

  // Refresh when a decision is taken from a notification.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMsg = (e: MessageEvent) => { if (e.data?.type === "request-updated") router.refresh(); };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, [router]);

  function move(r: RequestRow, status: RequestStatus) {
    setError(null);
    setNotice(null);
    setConfirmReject(null);
    const refunding = status === "rejected" && r.orders?.payment_status === "paid" && r.amount_cents > 0 && !r.refund_status;
    startTransition(async () => {
      if (!refunding) apply({ id: r.id, status });
      else setBusy(r.id);
      const res = await setRequestStatus(r.id, status);
      setBusy(null);
      if (!res.ok) setError(res.error);
      else if (refunding) setNotice(res.data?.message ?? null);
      router.refresh();
    });
  }

  // Priority requests first in "Por decidir" and "A seguir"; most recent first once done.
  const list = optimistic
    .filter((r) => r.status === tab)
    .sort((a, b) =>
      tab === "pending" || tab === "approved"
        ? Number(b.priority) - Number(a.priority) || a.created_at.localeCompare(b.created_at)
        : (b.played_at ?? b.created_at).localeCompare(a.played_at ?? a.created_at),
    );
  const count = (s: RequestStatus) => optimistic.filter((r) => r.status === s).length;

  return (
    <div>
      <div className="scrollbar-none flex gap-1 overflow-x-auto rounded-full border border-white/5 bg-charcoal-800 p-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={cn("flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm transition", tab === t.key ? "bg-white text-black" : "text-zinc-400 hover:text-white")}>
            {t.label}
            <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", tab === t.key ? "bg-black/10" : "bg-white/5")}>{count(t.key)}</span>
          </button>
        ))}
      </div>
      {error && <p className="mt-3 text-sm text-red-400" role="alert">{error}</p>}
      {notice && <p className="mt-3 text-sm text-emerald-400" role="status">{notice}</p>}

      <ul className="mt-4 space-y-2">
        {list.length === 0 && (
          <li className="grid place-items-center rounded-2xl border border-dashed border-white/10 py-12 text-sm text-zinc-500">
            <Disc3 className="mb-3 size-6 animate-spin-slow" /> Nada por aqui
          </li>
        )}
        {list.map((r) => {
          const paid = r.orders?.payment_status === "paid" && r.amount_cents > 0;
          const refunded = r.refund_status === "succeeded" || r.refund_status === "pending";
          return (
            <li key={r.id} className={cn("animate-fade-up rounded-2xl border bg-card p-3", r.priority ? "border-amber-300/40" : "border-white/[0.06]")}>
              <div className="flex items-center gap-3">
                {r.kind === "suggestion" ? (
                  <div className="grid size-14 shrink-0 place-items-center rounded-xl border border-dashed border-white/20"><Lightbulb className="size-5 text-zinc-400" /></div>
                ) : (
                  <Artwork src={r.artwork_url} alt={`${r.title} — ${r.artist}`} className="size-14 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.title}</p>
                  <p className="truncate text-sm text-zinc-400">{r.artist}{r.genre ? ` · ${genreLabel(r.genre)}` : ""}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    {r.priority && <span className="flex items-center gap-1 font-semibold text-amber-300"><Zap className="size-3" /> Prioritário</span>}
                    {r.kind === "suggestion" && <span className="text-amber-300">Sugestão</span>}
                    <span>{r.amount_cents ? formatPrice(r.amount_cents, currency) : "Grátis"}</span>
                    {r.orders?.requester_name && <span>· de {r.orders.requester_name}</span>}
                    <span>· {new Date(r.created_at).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}</span>
                  </div>
                </div>
                <div className="hidden sm:block">{r.orders && <PaymentBadge status={r.orders.payment_status} />}</div>
              </div>
              {r.orders?.message && <p className="mt-3 rounded-xl bg-white/[0.03] px-3 py-2 text-sm italic text-zinc-300">“{r.orders.message}”</p>}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {busy === r.id && <span className="flex items-center gap-2 text-sm text-zinc-400"><Loader2 className="size-4 animate-spin" /> A reembolsar…</span>}
                {busy !== r.id && r.status === "pending" && confirmReject !== r.id && (<>
                  <Button size="sm" onClick={() => move(r, "approved")}><Check /> Aceitar</Button>
                  <Button size="sm" variant="outline" onClick={() => (paid ? setConfirmReject(r.id) : move(r, "rejected"))}><X /> Recusar</Button>
                </>)}
                {busy !== r.id && confirmReject === r.id && (<>
                  <span className="text-sm text-zinc-300">Recusar e devolver {formatPrice(r.amount_cents, currency)} ao cliente?</span>
                  <Button size="sm" variant="destructive" onClick={() => move(r, "rejected")}><Undo2 /> Recusar e reembolsar</Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmReject(null)}>Cancelar</Button>
                </>)}
                {r.status === "approved" && (<>
                  <Button size="sm" onClick={() => move(r, "played")}><Disc3 /> Marcar como tocada</Button>
                  <Button size="sm" variant="ghost" onClick={() => move(r, "pending")}><RotateCcw /> Voltar a decidir</Button>
                </>)}
                {(r.status === "played" || r.status === "rejected") && busy !== r.id && (
                  <>
                    <RequestBadge status={r.status} />
                    {refunded && (
                      <Badge variant="muted">
                        {r.refund_status === "pending" ? "Reembolso em curso" : `Reembolsado ${formatPrice(r.refund_amount_cents ?? r.amount_cents, currency)}`}
                      </Badge>
                    )}
                    {r.refund_status === "failed" && <Badge variant="danger">Reembolso falhou</Badge>}
                    {!refunded && <Button size="sm" variant="ghost" onClick={() => move(r, "pending")}><RotateCcw /> Reabrir</Button>}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
