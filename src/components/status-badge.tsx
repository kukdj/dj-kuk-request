import { Badge } from "@/components/ui/badge";
import type { PaymentStatus, RequestStatus } from "@/lib/types";

const PAYMENT: Record<PaymentStatus, { label: string; variant: "success" | "warning" | "danger" | "muted" }> = {
  pending: { label: "A aguardar pagamento", variant: "warning" },
  paid: { label: "Pago", variant: "success" },
  free: { label: "Grátis", variant: "success" },
  failed: { label: "Pagamento falhou", variant: "danger" },
  expired: { label: "Pagamento expirou", variant: "muted" },
  refunded: { label: "Reembolsado", variant: "muted" },
};

const REQUEST: Record<RequestStatus, { label: string; variant: "success" | "warning" | "danger" | "muted" | "default" }> = {
  pending: { label: "Em análise", variant: "warning" },
  approved: { label: "Aprovado", variant: "success" },
  rejected: { label: "Recusado", variant: "danger" },
  played: { label: "Já tocou", variant: "default" },
};

export const PaymentBadge = ({ status }: { status: PaymentStatus }) => (
  <Badge variant={PAYMENT[status].variant}>{PAYMENT[status].label}</Badge>
);
export const RequestBadge = ({ status }: { status: RequestStatus }) => (
  <Badge variant={REQUEST[status].variant}>{REQUEST[status].label}</Badge>
);
