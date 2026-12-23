import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicEvent } from "@/lib/queries/public";
import { formatPrice, siteUrl } from "@/lib/utils";
import { ScreenQr } from "@/components/public/screen-qr";
import { PrintButton } from "@/components/public/print-button";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await getPublicEvent((await params).slug);
  return { title: event ? `Flyer · ${event.name}` : "Flyer", robots: { index: false } };
}

const INK = "#0A0A0B";
const MUTED = "#52525B";
const BODY = "#3F3F46";
const GREEN = "#0E8A5F";

/** Printable A4 flyer for an event: big headline, its QR code, three steps and its real prices. */
export default async function FlyerPage({ params }: Props) {
  const event = await getPublicEvent((await params).slug);
  if (!event) notFound();
  const url = `${siteUrl()}/e/${event.slug}`;
  const price = (c: number) => (c === 0 ? "Grátis" : formatPrice(c, event.currency));
  const priorityOn = event.priority_price_cents > event.request_price_cents;
  const date = event.starts_at
    ? new Intl.DateTimeFormat("pt-PT", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Lisbon" }).format(new Date(event.starts_at))
    : null;
  const n = event.max_songs_per_guest;

  const steps = [
    { title: "Lê o QR", body: "Sem app, sem conta. Abre logo no telemóvel." },
    { title: "Escolhe", body: "Procura por música, artista ou género — ou sugere uma nova." },
    { title: "Paga e acompanha", body: "Recebes um aviso quando o DJ aceitar e quando a tua música tocar." },
  ];

  return (
    <main className="flyer-screen">
      <style>{`
        .flyer-screen { min-height: 100dvh; background: #27272a; padding: 24px 16px 48px; overflow-x: auto; }
        .flyer-toolbar { max-width: 794px; margin: 0 auto 16px; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; color: #e4e4e7; font-size: 14px; }
        .flyer-page { width: 794px; height: 1123px; margin: 0 auto; box-shadow: 0 20px 60px rgba(0,0,0,.45); }
        @page { size: A4; margin: 0; }
        @media print {
          html, body { background: #F5F3EE !important; }
          .flyer-screen { padding: 0; background: none; min-height: 0; overflow: visible; }
          .flyer-toolbar { display: none; }
          .flyer-page { width: 210mm; height: 297mm; box-shadow: none; margin: 0; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div className="flyer-toolbar">
        <span>Flyer A4 de <strong>{event.name}</strong>. No diálogo de impressão escolhe “Guardar como PDF” para o teres em ficheiro.</span>
        <PrintButton />
      </div>

      <div className="flyer-page" style={{ boxSizing: "border-box", padding: "52px 56px 48px", background: "#F5F3EE", color: INK, fontFamily: "var(--font-sans), Inter, system-ui, sans-serif", display: "flex", flexDirection: "column", gap: 26, overflow: "hidden" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className="font-display" style={{ display: "flex", alignItems: "center", gap: 12, fontWeight: 700, fontSize: 22 }}>
            <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill={INK} /><circle cx="20" cy="20" r="13" fill="none" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" /><circle cx="20" cy="20" r="3.5" fill="#FFFFFF" /></svg>
            <span>DJ KUK <span style={{ fontWeight: 600, color: MUTED }}>REQUEST</span></span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 600, letterSpacing: "0.18em", textTransform: "uppercase", border: `1.5px solid ${INK}`, borderRadius: 999, padding: "8px 16px" }}>
            <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true"><rect x="0" y="5" width="3" height="9" rx="1.5" fill={GREEN} /><rect x="4.3" y="1" width="3" height="13" rx="1.5" fill={GREEN} /><rect x="8.6" y="7" width="3" height="7" rx="1.5" fill={GREEN} /><rect x="12.9" y="3" width="3" height="11" rx="1.5" fill={GREEN} /></svg>
            Pedidos ao vivo
          </div>
        </div>

        {/* Headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 600, letterSpacing: "0.22em", textTransform: "uppercase", color: MUTED }}>{event.dj_name} apresenta · {event.name}</p>
          <h1 className="font-display" style={{ margin: 0, fontWeight: 800, fontSize: 96, lineHeight: 0.9, letterSpacing: "-0.035em", textWrap: "balance" }}>Pede a tua música.</h1>
          <p style={{ margin: 0, fontSize: 20, lineHeight: 1.4, color: BODY }}>
            Lê o QR code, escolhe a música e o DJ toca-a para ti. <span style={{ color: MUTED }}>Request a song.</span>
          </p>
        </div>

        {/* QR + steps */}
        <div style={{ display: "grid", gridTemplateColumns: "298px minmax(0, 1fr)", gap: 36, alignItems: "center", flexGrow: 1 }}>
          <div style={{ background: INK, borderRadius: 28, padding: 24, display: "flex", flexDirection: "column", gap: 16, alignItems: "center" }}>
            <div style={{ width: 250 }}><ScreenQr url={url} /></div>
            <p className="font-display" style={{ margin: 0, color: "#FFFFFF", fontWeight: 700, fontSize: 22, textAlign: "center" }}>Aponta a câmara</p>
            <p style={{ margin: "-8px 0 0", color: "#D4D4D8", fontSize: 13, textAlign: "center", wordBreak: "break-all" }}>{url.replace(/^https?:\/\//, "")}</p>
          </div>
          <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 22 }}>
            {steps.map((s, i) => (
              <li key={s.title} style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
                <span className="font-display" style={{ flex: "none", width: 44, height: 44, borderRadius: 999, background: i === 2 ? GREEN : INK, color: "#FFFFFF", fontWeight: 800, fontSize: 20, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</span>
                <div>
                  <p className="font-display" style={{ margin: 0, fontWeight: 700, fontSize: 23 }}>{s.title}</p>
                  <p style={{ margin: "4px 0 0", fontSize: 16, lineHeight: 1.45, color: BODY }}>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* Prices */}
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${priorityOn ? 3 : 2}, minmax(0, 1fr))`, gap: 12 }}>
          <div style={{ border: `1.5px solid ${INK}`, borderRadius: 20, padding: "16px 18px" }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: MUTED }}>Pedido</p>
            <p className="font-display" style={{ margin: "6px 0 0", fontWeight: 800, fontSize: 40, lineHeight: 1 }}>{price(event.request_price_cents)}</p>
          </div>
          {priorityOn && (
            <div style={{ background: INK, color: "#FFFFFF", borderRadius: 20, padding: "16px 18px" }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "#FCD34D", display: "flex", alignItems: "center", gap: 6 }}>
                <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M7 0 0 8h5l-1 6 7-8H6z" fill="#FCD34D" /></svg>Prioritário
              </p>
              <p className="font-display" style={{ margin: "6px 0 0", fontWeight: 800, fontSize: 40, lineHeight: 1 }}>{price(event.priority_price_cents)}</p>
              <p style={{ margin: "6px 0 0", fontSize: 13, color: "#D4D4D8" }}>Passa à frente na fila</p>
            </div>
          )}
          <div style={{ border: `1.5px solid ${INK}`, borderRadius: 20, padding: "16px 18px" }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: MUTED }}>Sugestão</p>
            <p className="font-display" style={{ margin: "6px 0 0", fontWeight: 800, fontSize: 40, lineHeight: 1 }}>{price(event.suggestion_price_cents)}</p>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: MUTED }}>Não está na lista? Sugere</p>
          </div>
        </div>

        {/* Good to know + footer */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 22px", fontSize: 15, color: "#27272A" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C1 8.6 3 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5 19 5 21 8.6 19.6 11.8 17.5 16.4 12 21 12 21z" fill="#E11D48" /></svg>Vota grátis nas músicas que queres ouvir</span>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>Deixa uma dedicatória para o ecrã</span>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>Até {n} {n === 1 ? "música" : "músicas"} por pessoa</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "space-between", alignItems: "baseline", borderTop: `1.5px solid ${INK}`, paddingTop: 14, fontSize: 14, color: BODY }}>
            <span><strong style={{ color: INK }}>{event.name}</strong>{event.venue ? ` · ${event.venue}` : ""}{date ? ` · ${date}` : ""}</span>
            <span>Pagamento seguro com cartão · Stripe</span>
          </div>
        </div>
      </div>
    </main>
  );
}
