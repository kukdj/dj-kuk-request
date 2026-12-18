"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";
import { toggleAccepting } from "@/lib/actions/events";
import { Button } from "@/components/ui/button";

export function AcceptingToggle({ id, accepting }: { id: string; accepting: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant={accepting ? "outline" : "default"}
      disabled={pending}
      onClick={() => start(async () => { await toggleAccepting(id, !accepting); router.refresh(); })}
    >
      {accepting ? <><Pause /> Pause requests</> : <><Play /> Open requests</>}
    </Button>
  );
}
