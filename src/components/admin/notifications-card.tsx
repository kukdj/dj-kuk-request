"use client";

import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, BellRing, Loader2, Smartphone } from "lucide-react";
import { deletePushSubscription, savePushSubscription, sendTestPush } from "@/lib/actions/push";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function NotificationsCard() {
  const [state, setState] = useState<State>("loading");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      if (Notification.permission === "denied") return setState("denied");
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
      if (sub) savePushSubscription(sub.toJSON()); // keep server copy fresh
    })().catch(() => setState("unsupported"));
  }, []);

  function enable() {
    setMsg(null);
    start(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") return setState(permission === "denied" ? "denied" : "off");
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
        });
        const res = await savePushSubscription(sub.toJSON());
        if (!res.ok) throw new Error(res.error);
        setState("on");
        const test = await sendTestPush();
        setMsg(test.ok ? "Ativado! Enviámos uma notificação de teste." : test.error);
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "Não foi possível ativar");
      }
    });
  }

  function disable() {
    start(async () => {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      setMsg(null);
    });
  }

  function test() {
    start(async () => {
      const res = await sendTestPush();
      setMsg(res.ok ? "Notificação de teste enviada." : res.error);
    });
  }

  const Icon = state === "on" ? BellRing : state === "denied" ? BellOff : state === "ios-install" ? Smartphone : Bell;

  return (
    <Card className="p-5">
      <div className="flex items-start gap-4">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-white/5"><Icon className="size-5" /></div>
        <div className="min-w-0 flex-1">
          <p className="font-medium">Notificações de pedidos</p>
          <p className="mt-1 text-sm text-zinc-400">
            {state === "on" && "Ativas neste dispositivo. Podes aceitar ou recusar direto na notificação."}
            {state === "off" && "Recebe um aviso a cada pedido pago, com botões Aceitar e Recusar."}
            {state === "loading" && "A verificar…"}
            {state === "denied" && "Bloqueadas no navegador. Permite as notificações nas definições do site e recarrega."}
            {state === "unsupported" && "Este navegador não suporta notificações push."}
            {state === "ios-install" && "No iPhone: toca em Partilhar → “Adicionar ao ecrã principal”, abre o DJ KUK a partir do ícone e ativa aqui."}
          </p>
          {msg && <p className="mt-2 text-sm text-zinc-300">{msg}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {state === "off" && <Button size="sm" onClick={enable} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Bell />} Ativar neste dispositivo</Button>}
            {state === "on" && (
              <>
                <Button size="sm" variant="secondary" onClick={test} disabled={pending}>{pending && <Loader2 className="animate-spin" />} Enviar teste</Button>
                <Button size="sm" variant="ghost" onClick={disable} disabled={pending}>Desativar</Button>
              </>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
