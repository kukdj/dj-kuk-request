import { Badge } from "@/components/ui/badge";
import type { PaymentStatus, RequestStatus } from "@/lib/types";

const PAYMENT: Record<PaymentStatus, { label: string; variant: "success" | "warning" | "danger" | "muted" }> = {
  pending: { label: "Awaiting payment", variant: "warning" },
  paid: { label: "Paid", variant: "success" },
  free: { label: "Free", variant: "success" },
  failed: { label: "Payment failed", variant: "danger" },
  expired: { label: "Checkout expired", variant: "muted" },
  refunded: { label: "Refunded", variant: "muted" },
};

const REQUEST: Record<RequestStatus, { label: string; variant: "success" | "warning" | "danger" | "muted" | "default" }> = {
  pending: { label: "In review", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Declined", variant: "danger" },
  played: { label: "Played", variant: "default" },
};

export const PaymentBadge = ({ status }: { status: PaymentStatus }) => (
  <Badge variant={PAYMENT[status].variant}>{PAYMENT[status].label}</Badge>
);
export const RequestBadge = ({ status }: { status: RequestStatus }) => (
  <Badge variant={REQUEST[status].variant}>{REQUEST[status].label}</Badge>
);
