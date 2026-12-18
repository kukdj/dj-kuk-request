"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Loader2, Plus } from "lucide-react";
import { playlistSchema, type PlaylistFormInput } from "@/lib/validations";
import { createPlaylist } from "@/lib/actions/playlists";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export function NewPlaylist() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<PlaylistFormInput, unknown, z.output<typeof playlistSchema>>({ resolver: zodResolver(playlistSchema), defaultValues: { name: "", description: "" } });

  async function onSubmit() {
    setError(null);
    const res = await createPlaylist(form.getValues());
    if (!res.ok || !res.data) return setError(res.ok ? "Failed" : res.error);
    setOpen(false);
    router.push(`/admin/playlists/${res.data.id}`);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild><Button><Plus /> New playlist</Button></SheetTrigger>
      <SheetContent side="center" className="p-6 sm:p-8">
        <SheetTitle className="font-display text-2xl font-bold">New playlist</SheetTitle>
        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <Field label="Name" htmlFor="pl-name" error={form.formState.errors.name?.message}>
            <Input id="pl-name" {...form.register("name")} />
          </Field>
          <Field label="Description" htmlFor="pl-desc">
            <Textarea id="pl-desc" {...form.register("description")} />
          </Field>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Loader2 className="animate-spin" />} Create
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
