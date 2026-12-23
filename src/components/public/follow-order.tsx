"use client";

import type { Lang } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import { NotifyMe, usePush } from "@/components/public/welcome";

/** "Avisa-me quando a minha música tocar" on the order page. */
export function FollowOrder({ orderId, lang }: { orderId: string; lang: Lang }) {
  const tr = t(lang);
  const watch = usePush(`/api/orders/${orderId}/watch`, true, lang, tr.notifyFailed);
  if (watch.state === "checking") return null;
  return (
    <div className="mt-8 rounded-2xl border border-white/[0.06] bg-card p-5 text-center">
      <NotifyMe tr={tr} watch={watch} action={tr.followTitle} onText={tr.followOn} hint={tr.followBody} />
    </div>
  );
}
