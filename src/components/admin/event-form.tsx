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
import { GENRES, genreLabel } from "@/lib/genres";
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
      playlistId: !event || event.all_songs ? "library" : event.playlist_id ?? "",
      requestPrice: event ? event.request_price_cents / 100 : 1,
      suggestionPrice: event ? event.suggestion_price_cents / 100 : 1,
      priorityPrice: event ? event.priority_price_cents / 100 : 3,
      maxSongsPerGuest: event?.max_songs_per_guest ?? 3,
      hiddenGenres: event?.hidden_genres ?? [],
      blockRepeats: event?.block_repeats ?? true,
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
      <Field label="Preço prioritário" htmlFor="priorityPrice" error={errors.priorityPrice?.message}
        hint="Para passar à frente na fila. 0 = desligado">
        <Input id="priorityPrice" type="number" step="0.5" min="0" inputMode="decimal" {...register("priorityPrice")} />
      </Field>
      <Field label="Máximo de músicas por pessoa" htmlFor="maxSongsPerGuest" error={errors.maxSongsPerGuest?.message}
        hint="Pedidos recusados não contam">
        <Input id="maxSongsPerGuest" type="number" step="1" min="1" max="50" inputMode="numeric" {...register("maxSongsPerGuest")} />
      </Field>
      <Field label="Moeda" htmlFor="currency">
        <Select id="currency" {...register("currency")}>
          <option value="eur">EUR €</option><option value="usd">USD $</option><option value="gbp">GBP £</option><option value="brl">BRL R$</option>
        </Select>
      </Field>
      <div className="flex flex-col justify-end gap-3 pb-1">
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-4 accent-white" {...register("isActive")} /> Página do evento visível</label>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-4 accent-white" {...register("acceptingRequests")} /> Pedidos abertos</label>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-4 accent-white" {...register("blockRepeats")} /> Não deixar pedir músicas que já tocaram</label>
      </div>

      <fieldset className="sm:col-span-2">
        <legend className="mb-2 text-sm font-medium">Esconder géneros neste evento</legend>
        <div className="flex flex-wrap gap-2">
          {GENRES.map((g) => (
            <label key={g} className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-xs has-[:checked]:border-red-400/50 has-[:checked]:bg-red-400/10 has-[:checked]:text-red-200">
              <input type="checkbox" value={g} className="size-3.5 accent-red-400" {...register("hiddenGenres")} /> {genreLabel(g)}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-500">Os géneros marcados não aparecem aos convidados.</p>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 pt-2 sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="animate-spin" />}{event ? "Guardar alterações" : "Criar evento"}</Button>
        {event && <Button type="button" variant="ghost" className="text-red-400" onClick={onDelete}><Trash2 /> Apagar</Button>}
        {saved && <span className="text-sm text-emerald-400">Guardado</span>}
        {error && <span className="text-sm text-red-400" role="alert">{error}</span>}
      </div>
    </form>
  );
}
