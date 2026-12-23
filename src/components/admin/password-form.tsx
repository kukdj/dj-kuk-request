"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

const schema = z
  .object({
    password: z.string().min(10, "Pelo menos 10 caracteres").max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "As palavras-passe não coincidem", path: ["confirm"] });
type Values = z.infer<typeof schema>;

export function PasswordForm({ setup }: { setup: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { password: "", confirm: "" } });

  async function onSubmit({ password }: Values) {
    setError(null);
    const { error } = await createClient().auth.updateUser({ password });
    if (error) return setError(error.message);
    setDone(true);
    form.reset();
    if (setup) router.push("/admin");
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <Field label="Nova palavra-passe" htmlFor="pw" error={form.formState.errors.password?.message}>
        <Input id="pw" type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirmar palavra-passe" htmlFor="pw2" error={form.formState.errors.confirm?.message}>
        <Input id="pw2" type="password" autoComplete="new-password" {...form.register("confirm")} />
      </Field>
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
      {done && !setup && <p className="text-sm text-emerald-400">Palavra-passe atualizada</p>}
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting && <Loader2 className="animate-spin" />} Guardar palavra-passe
      </Button>
    </form>
  );
}
