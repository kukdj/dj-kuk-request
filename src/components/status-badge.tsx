import { Badge } from "@/components/ui/badge";
import { t, type Lang } from "@/lib/i18n";
import type { PaymentStatus, RequestStatus } from "@/lib/types";

const PAYMENT: Record<PaymentStatus, "success" | "warning" | "danger" | "muted"> = {
  pending: "warning", paid: "success", free: "success", failed: "danger", expired: "muted", refunded: "muted",
};
const REQUEST: Record<RequestStatus, "success" | "warning" | "danger" | "muted" | "default"> = {
  pending: "warning", approved: "success", rejected: "danger", played: "default",
};

export const PaymentBadge = ({ status, lang = "pt" }: { status: PaymentStatus; lang?: Lang }) => (
  <Badge variant={PAYMENT[status]}>{t(lang)[`pay_${status}`]}</Badge>
);
export const RequestBadge = ({ status, lang = "pt" }: { status: RequestStatus; lang?: Lang }) => (
  <Badge variant={REQUEST[status]}>{t(lang)[`req_${status}`]}</Badge>
);
