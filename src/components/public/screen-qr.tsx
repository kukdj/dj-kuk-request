"use client";

import { QRCodeSVG } from "qrcode.react";

export function ScreenQr({ url }: { url: string }) {
  return (
    <div className="rounded-3xl bg-white p-5">
      <QRCodeSVG value={url} level="M" marginSize={0} className="h-auto w-full" />
    </div>
  );
}
