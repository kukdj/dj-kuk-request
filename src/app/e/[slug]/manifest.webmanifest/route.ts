import { NextResponse, type NextRequest } from "next/server";
import { getPublicEvent } from "@/lib/queries/public";

export const runtime = "nodejs";

/** Per-event web app manifest: "Adicionar ao ecrã principal" opens this event, not the DJ dashboard. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const event = await getPublicEvent((await params).slug);
  if (!event) return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
  const path = `/e/${event.slug}`;
  return NextResponse.json(
    {
      id: path,
      name: `${event.name} · DJ KUK`,
      short_name: "DJ KUK",
      description: "Pede músicas ao DJ e recebe um aviso quando os pedidos abrirem.",
      start_url: path,
      scope: "/",
      display: "standalone",
      background_color: "#0a0a0b",
      theme_color: "#0a0a0b",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" } },
  );
}
