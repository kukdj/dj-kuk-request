"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Loader2, Trash2 } from "lucide-react";
import { eventSchema, type EventFormInput } from "@/lib/validations";
import { createEvent, deleteEvent, updateEvent } from "@/lib/actions/events";
import type { EventRow } from "@/lib/types";
import { slugify } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function EventForm({ event, playlists }: { event?: EventRow; playlists: { id: string; name: string }[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const form = useForm<EventFormInput, unknown, z.output<typeof eventSchema>>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      name: event?.name ?? "",
      slug: event?.slug ?? "",
      djName: event?.dj_name ?? "DJ KUK",
      tagline: event?.tagline ?? "",
      venue: event?.venue ?? "",
      startsAt: toLocalInput(event?.starts_at ?? null),
      playlistId: event?.all_songs ? "library" : event?.playlist_id ?? "",
      requestPrice: event ? event.request_price_cents / 100 : 1,
      suggestionPrice: event ? event.suggestion_price_cents / 100 : 1,
      currency: (event?.currency as EventFormInput["currency"]) ?? "eur",
      isActive: event?.is_active ?? true,
      acceptingRequests: event?.accepting_requests ?? false,
    },
  });
  const { register, formState: { errors, isSubmitting } } = form;

  async function onSubmit(values: EventFormInput) {
    setError(null);
    setSaved(false);
    const res = event ? await updateEvent(event.id, values) : await createEvent(values);
    if (!res.ok) return setError(res.error);
    if (!event && res.data) router.push(`/admin/events/${res.data.id}`);
    else { setSaved(true); router.refresh(); }
  }

  async function onDelete() {
    if (!event) return;
    const typed = window.prompt(`Escreve "${event.slug}" para apagar este evento e todos os pedidos.`);
    if (typed !== event.slug) return;
    const res = await deleteEvent(event.id);
    if (!res.ok) return setError(res.error);
    router.push("/admin/events");
  }

  // Submit raw values: the server action re-validates with the same schema.
  return (
    <form onSubmit={form.handleSubmit(() => onSubmit(form.getValues()))} className="grid gap-5 sm:grid-cols-2" noValidate>
      <Field label="Nome do evento" htmlFor="name" error={errors.name?.message} className="sm:col-span-2">
        <Input id="name" {...register("name", {
          onChange: (e) => { if (!event && !form.getFieldState("slug").isDirty) form.setValue("slug", slugify(e.target.value)); },
        })} />
      </Field>
      <Field label="Link público" htmlFor="slug" error={errors.slug?.message} hint="Usado no QR code: /e/o-teu-link">
        <Input id="slug" {...register("slug")} />
      </Field>
      <Field label="Nome do DJ" htmlFor="djName" error={errors.djName?.message}>
        <Input id="djName" {...register("djName")} />
      </Field>
      <Field label="Frase" htmlFor="tagline" error={errors.tagline?.message} className="sm:col-span-2">
        <Input id="tagline" placeholder="A tua música. O teu momento." {...register("tagline")} />
      </Field>
      <Field label="Local" htmlFor="venue" error={errors.venue?.message}>
        <Input id="venue" {...register("venue")} />
      </Field>
      <Field label="Começa às" htmlFor="startsAt" error={errors.startsAt?.message}>
        <Input id="startsAt" type="datetime-local" {...register("startsAt")} />
      </Field>
      <Field label="Músicas do evento" htmlFor="playlistId" error={errors.playlistId?.message} className="sm:col-span-2"
        hint="Músicas que os convidados podem pedir">
        <Select id="playlistId" {...register("playlistId")}>
          <option value="library">Todas as músicas da biblioteca</option>
          <option value="">Sem músicas (só sugestões)</option>
          {playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </Field>
      <Field label="Preço do pedido" htmlFor="requestPrice" error={errors.requestPrice?.message}>
        <Input id="requestPrice" type="number" step="0.5" min="0" inputMode="decimal" {...register("requestPrice")} />
      </Field>
      <Field label="Preço da sugestão" htmlFor="suggestionPrice" error={errors.suggestionPrice?.message}>
        <Input id="suggestionPrice" type="number" step="0.5" min="0" inputMode="decimal" {...register("suggestionPrice")} />
      </Field>
      <Field label="Moeda" htmlFor="currency">
        <Select id="currency" {...register("currency")}>
          <option value="eur">EUR €</option><option value="usd">USD $</option><option value="gbp">GBP £</option><option value="brl">BRL R$</option>
        </Select>
      </Field>
      <div className="flex flex-col justify-end gap-3 pb-1">
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-4 accent-white" {...register("isActive")} /> Página do evento visível</label>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-4 accent-white" {...register("acceptingRequests")} /> Pedidos abertos</label>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2 sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="animate-spin" />}{event ? "Guardar alterações" : "Criar evento"}</Button>
        {event && <Button type="button" variant="ghost" className="text-red-400" onClick={onDelete}><Trash2 /> Apagar</Button>}
        {saved && <span className="text-sm text-emerald-400">Guardado</span>}
        {error && <span className="text-sm text-red-400" role="alert">{error}</span>}
      </div>
    </form>
  );
}
