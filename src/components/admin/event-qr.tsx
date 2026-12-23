"use client";

import { useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Check, Copy, Download, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EventQr({ url, slug }: { url: string; slug: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  function download() {
    const canvas = wrap.current?.querySelector("canvas");
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `dj-kuk-request-${slug}.png`;
    a.click();
  }

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div>
      <div ref={wrap} className="mx-auto w-fit rounded-2xl bg-white p-4">
        <QRCodeCanvas value={url} size={480} level="M" marginSize={0} style={{ width: 200, height: 200 }} />
      </div>
      <p className="mt-4 break-all text-center text-xs text-zinc-400">{url}</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Button variant="secondary" size="sm" onClick={download}><Download /> PNG</Button>
        <Button variant="secondary" size="sm" onClick={copy}>{copied ? <Check /> : <Copy />} Link</Button>
        <Button variant="secondary" size="sm" asChild><a href={url} target="_blank" rel="noreferrer"><ExternalLink /> Abrir</a></Button>
      </div>
    </div>
  );
}
