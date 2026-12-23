"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play, Square } from "lucide-react";
import { toggleAccepting } from "@/lib/actions/events";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AcceptingToggle({
  id,
  accepting,
  size = "lg",
  className,
}: {
  id: string;
  accepting: boolean;
  size?: "sm" | "lg";
  className?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  function onClick() {
    if (accepting && !confirm("Fechar os pedidos? Os convidados deixam de poder pedir músicas.")) return;
    setMsg(null);
    start(async () => {
      const res = await toggleAccepting(id, !accepting);
      if (!res.ok) setMsg(res.error);
      else if (!accepting) {
        const n = res.data?.notified ?? 0;
        setMsg(n ? `Pedidos abertos · avisámos ${n} ${n === 1 ? "pessoa" : "pessoas"}` : "Pedidos abertos");
      }
      router.refresh();
    });
  }

  return (
    <div className={cn("flex flex-col items-end gap-1", className)}>
      <Button
        size={size}
        variant={accepting ? "outline" : "default"}
        disabled={pending}
        onClick={onClick}
        className={cn(!accepting && "bg-emerald-400 text-black shadow-[0_8px_30px_-8px_rgba(52,211,153,0.6)] hover:bg-emerald-300")}
      >
        {pending ? <Loader2 className="animate-spin" /> : accepting ? <Square /> : <Play />}
        {accepting ? "Fechar pedidos" : "Começar pedidos"}
      </Button>
      {msg && <p className="text-xs text-zinc-400" role="status">{msg}</p>}
    </div>
  );
}
