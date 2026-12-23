"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Ticket, Trash2 } from "lucide-react";
import { createPromoCode, deletePromoCode } from "@/lib/actions/promo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type PromoRow = { id: string; code: string; free_songs: number; max_uses: number | null; uses: number };

/** Gift codes for an event: e.g. ANIVERSARIO = 3 free songs, up to 1 person. */
export function PromoCodes({ eventId, codes }: { eventId: string; codes: PromoRow[] }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [free, setFree] = useState("1");
  const [maxUses, setMaxUses] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function add() {
    setError(null);
    start(async () => {
      const res = await createPromoCode({ eventId, code, freeSongs: free, maxUses });
      if (!res.ok) return setError(res.error);
      setCode(""); setFree("1"); setMaxUses("");
      router.refresh();
    });
  }

  function remove(id: string, c: string) {
    if (!confirm(`Apagar o código ${c}?`)) return;
    start(async () => {
      const res = await deletePromoCode(id, eventId);
      if (!res.ok) setError(res.error);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {codes.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2 text-sm">
            <Ticket className="size-4 shrink-0 text-zinc-500" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono font-semibold">{c.code}</p>
              <p className="text-xs text-zinc-500">
                {c.free_songs} {c.free_songs === 1 ? "música grátis" : "músicas grátis"} · usado {c.uses}{c.max_uses ? `/${c.max_uses}` : ""} {c.uses === 1 ? "vez" : "vezes"}
              </p>
            </div>
            <Button size="icon" variant="ghost" aria-label={`Apagar ${c.code}`} disabled={pending} onClick={() => remove(c.id, c.code)}><Trash2 /></Button>
          </li>
        ))}
        {codes.length === 0 && <li className="text-sm text-zinc-500">Ainda não há códigos.</li>}
      </ul>
      <div className="grid grid-cols-[1fr_auto_auto] gap-2">
        <Input aria-label="Código" placeholder="ANIVERSARIO" value={code} maxLength={30} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ""))} />
        <Input aria-label="Músicas grátis" title="Músicas grátis" type="number" min={1} max={10} className="w-16" value={free} onChange={(e) => setFree(e.target.value)} />
        <Input aria-label="Máximo de pessoas (vazio = sem limite)" title="Máximo de pessoas (vazio = sem limite)" type="number" min={1} placeholder="∞" className="w-16" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
      </div>
      <p className="-mt-2 text-xs text-zinc-500">Código · músicas grátis · máximo de pessoas (vazio = sem limite). Cada telemóvel só o usa uma vez.</p>
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
      <Button size="sm" variant="secondary" onClick={add} disabled={pending || code.length < 3}>
        {pending ? <Loader2 className="animate-spin" /> : <Plus />} Criar código
      </Button>
    </div>
  );
}
