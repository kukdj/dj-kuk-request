import "server-only";
import Stripe from "stripe";

let stripe: Stripe | null = null;

export const isStripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY);

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Missing STRIPE_SECRET_KEY");
  stripe ??= new Stripe(key, { appInfo: { name: "DJ KUK REQUEST" } });
  return stripe;
}
