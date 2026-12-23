import "server-only";
import { cookies, headers } from "next/headers";
import { pickLang, type Lang } from "@/lib/i18n";

/** Guest language: ?lang= first, then the PT/EN switch (cookie), then `fallback` (e.g. the order's), then the phone's language. */
export async function guestLang(query?: string, fallback?: string): Promise<Lang> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return pickLang(query ?? c.get("lang")?.value ?? fallback, h.get("accept-language"));
}
