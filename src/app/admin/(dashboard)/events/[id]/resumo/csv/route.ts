import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getEventSummary } from "@/lib/queries/summary";

export const runtime = "nodejs";

const STATUS: Record<string, string> = { pending: "Por decidir", approved: "Aceite", played: "Tocada", rejected: "Recusada" };
const PAY: Record<string, string> = { paid: "Pago", free: "Grátis", refunded: "Reembolsado" };

/** CSV for Excel (semicolon separated, UTF-8 with BOM, euros with a comma). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sessão expirada" }, { status: 401 });
  const { data: event } = await supabase.from("events").select("slug").eq("id", id).maybeSingle();
  if (!event) return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });

  const { requests } = await getEventSummary(supabase, id);
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // no formulas from guest text
    return /[;"\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const euros = (c: number | null) => (c ? (c / 100).toFixed(2).replace(".", ",") : "0,00");
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-PT", { timeZone: "Europe/Lisbon" }) : "");
  const rows = [
    ["Hora do pedido", "Tipo", "Música", "Artista", "Género", "Prioritário", "Estado", "Tocada às", "Pagamento", "Valor (€)", "Reembolsado (€)", "Nome", "Dedicatória"],
    ...requests.map((r) => [
      when(r.created_at), r.kind === "suggestion" ? "Sugestão" : "Pedido", r.title, r.artist, r.genre ?? "", r.priority ? "Sim" : "Não",
      STATUS[r.status] ?? r.status, when(r.played_at), PAY[r.orders.payment_status] ?? r.orders.payment_status, euros(r.amount_cents),
      r.refund_status === "succeeded" ? euros(r.refund_amount_cents ?? r.amount_cents) : "", r.orders.requester_name ?? "", r.orders.message ?? "",
    ]),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pedidos-${event.slug}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
