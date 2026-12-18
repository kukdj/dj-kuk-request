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
      playlistId: event?.playlist_id ?? "",
      requestPrice: event ? event.request_price_cents / 100 : 1,
      suggestionPrice: event ? event.suggestion_price_cents / 100 : 1,
      currency: (event?.currency as EventFormInput["currency"]) ?? "eur",
      isActive: event?.is_active ?? true,
      acceptingRequests: event?.accepting_requests ?? true,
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
    const typed = window.prompt(`Type "${event.slug}" to delete this event and all its requests.`);
    if (typed !== event.slug) return;
    const res = await deleteEvent(event.id);
    if (!res.ok) return setError(res.error);
    router.push("/admin/events");
  }

  // Submit raw values: the server action re-validates with the same schema.
  return (
    <form onSubmit={form.handleSubmit(() => onSubmit(form.getValues()))} className="grid gap-5 sm:grid-cols-2" noValidate>
      <Field label="Event name" htmlFor="name" error={errors.name?.message} className="sm:col-span-2">
        <Input id="name" {...register("name", {
          onChange: (e) => { if (!event && !form.getFieldState("slug").isDirty) form.setValue("slug", slugify(e.target.value)); },
        })} />
      </Field>
      <Field label="Public link" htmlFor="slug" error={errors.slug?.message} hint="Used in the QR code: /e/your-slug">
        <Input id="slug" {...register("slug")} />
      </Field>
      <Field label="DJ name" htmlFor="djName" error={errors.djName?.message}>
        <Input id="djName" {...register("djName")} />
      </Field>
      <Field label="Tagline" htmlFor="tagline" error={errors.tagline?.message} className="sm:col-span-2">
        <Input id="tagline" placeholder="Your song. Your moment." {...register("tagline")} />
      </Field>
      <Field label="Venue" htmlFor="venue" error={errors.venue?.message}>
        <Input id="venue" {...register("venue")} />
      </Field>
      <Field label="Starts at" htmlFor="startsAt" error={errors.startsAt?.message}>
        <Input id="startsAt" type="datetime-local" {...register("startsAt")} />
      </Field>
      <Field label="Playlist" htmlFor="playlistId" error={errors.playlistId?.message} className="sm:col-span-2"
        hint={playlists.length ? "Songs guests can request" : "Create a playlist first to let guests browse songs"}>
        <Select id="playlistId" {...register("playlistId")}>
          <option value="">No playlist (suggestions only)</option>
          {playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </Field>
      <Field label="Request price" htmlFor="requestPrice" error={errors.requestPrice?.message}>
        <Input id="requestPrice" type="number" step="0.5" min="0" inputMode="decimal" {...register("requestPrice")} />
      </Field>
      <Field label="Suggestion price" htmlFor="suggestionPrice" error={errors.suggestionPrice?.message}>
        <Input id="suggestionPrice" type="number" step="0.5" min="0" inputMode="decimal" {...register("suggestionPrice")} />
      </Field>
      <Field label="Currency" htmlFor="currency">
        <Select id="currency" {...register("currency")}>
          <option value="eur">EUR €</option><option value="usd">USD $</option><option value="gbp">GBP £</option><option value="brl">BRL R$</option>
        </Select>
      </Field>
      <div className="flex flex-col justify-end gap-3 pb-1">
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-4 accent-white" {...register("isActive")} /> Event page visible</label>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-4 accent-white" {...register("acceptingRequests")} /> Accepting requests</label>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2 sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="animate-spin" />}{event ? "Save changes" : "Create event"}</Button>
        {event && <Button type="button" variant="ghost" className="text-red-400" onClick={onDelete}><Trash2 /> Delete</Button>}
        {saved && <span className="text-sm text-emerald-400">Saved</span>}
        {error && <span className="text-sm text-red-400" role="alert">{error}</span>}
      </div>
    </form>
  );
}
