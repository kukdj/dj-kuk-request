"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check, Disc3, Lightbulb, RotateCcw, X } from "lucide-react";
import { setRequestStatus } from "@/lib/actions/events";
import type { RequestRow, RequestStatus } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";
import { Artwork } from "@/components/artwork";
import { Button } from "@/components/ui/button";
import { PaymentBadge, RequestBadge } from "@/components/status-badge";

const TABS: { key: RequestStatus; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Up next" },
  { key: "played", label: "Played" },
  { key: "rejected", label: "Declined" },
];

export function RequestQueue({ requests, currency }: { requests: RequestRow[]; currency: string }) {
  const [tab, setTab] = useState<RequestStatus>("pending");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [optimistic, apply] = useOptimistic(requests, (state, u: { id: string; status: RequestStatus }) =>
    state.map((r) => (r.id === u.id ? { ...r, status: u.status } : r)),
  );

  function move(id: string, status: RequestStatus) {
    setError(null);
    startTransition(async () => {
      apply({ id, status });
      const res = await setRequestStatus(id, status);
      if (!res.ok) setError(res.error);
    });
  }

  const list = optimistic.filter((r) => r.status === tab);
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

      <ul className="mt-4 space-y-2">
        {list.length === 0 && (
          <li className="grid place-items-center rounded-2xl border border-dashed border-white/10 py-12 text-sm text-zinc-500">
            <Disc3 className="mb-3 size-6 animate-spin-slow" /> Nothing here yet
          </li>
        )}
        {list.map((r) => (
          <li key={r.id} className="animate-fade-up rounded-2xl border border-white/[0.06] bg-card p-3">
            <div className="flex items-center gap-3">
              {r.kind === "suggestion" ? (
                <div className="grid size-14 shrink-0 place-items-center rounded-xl border border-dashed border-white/20"><Lightbulb className="size-5 text-zinc-400" /></div>
              ) : (
                <Artwork src={r.artwork_url} alt={`${r.title} — ${r.artist}`} className="size-14 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.title}</p>
                <p className="truncate text-sm text-zinc-400">{r.artist}{r.genre ? ` · ${r.genre}` : ""}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  {r.kind === "suggestion" && <span className="text-amber-300">Suggestion</span>}
                  <span>{formatPrice(r.amount_cents, currency)}</span>
                  {r.orders?.requester_name && <span>· from {r.orders.requester_name}</span>}
                  <span>· {new Date(r.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
              </div>
              <div className="hidden sm:block">{r.orders && <PaymentBadge status={r.orders.payment_status} />}</div>
            </div>
            {r.orders?.message && <p className="mt-3 rounded-xl bg-white/[0.03] px-3 py-2 text-sm italic text-zinc-300">“{r.orders.message}”</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {r.status === "pending" && (<>
                <Button size="sm" onClick={() => move(r.id, "approved")}><Check /> Approve</Button>
                <Button size="sm" variant="outline" onClick={() => move(r.id, "rejected")}><X /> Decline</Button>
              </>)}
              {r.status === "approved" && (<>
                <Button size="sm" onClick={() => move(r.id, "played")}><Disc3 /> Mark played</Button>
                <Button size="sm" variant="ghost" onClick={() => move(r.id, "pending")}><RotateCcw /> Back to review</Button>
              </>)}
              {(r.status === "played" || r.status === "rejected") && (
                <>
                  <RequestBadge status={r.status} />
                  <Button size="sm" variant="ghost" onClick={() => move(r.id, "pending")}><RotateCcw /> Reopen</Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
