import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const ALLOWED: EmailOtpType[] = ["invite", "recovery", "magiclink", "signup", "email"];

/** Exchanges a one-time email token for a session, then sends the DJ to set a password. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const fail = new URL("/admin/login?error=link", request.url);

  if (!tokenHash || !type || !ALLOWED.includes(type)) return NextResponse.redirect(fail);

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return NextResponse.redirect(fail);

  const next = type === "invite" || type === "recovery" ? "/admin/account?setup=1" : "/admin";
  return NextResponse.redirect(new URL(next, request.url));
}
