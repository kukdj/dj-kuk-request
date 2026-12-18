export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "code" in e && (e as { code?: string }).code === "23505") {
    return "That slug is already taken";
  }
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return "Something went wrong";
}
