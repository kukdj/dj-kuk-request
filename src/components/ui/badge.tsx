import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider",
  {
    variants: {
      variant: {
        default: "bg-white text-black",
        outline: "border border-white/15 text-zinc-300",
        muted: "bg-white/5 text-zinc-400",
        success: "bg-emerald-400/10 text-emerald-300 ring-1 ring-inset ring-emerald-400/20",
        warning: "bg-amber-400/10 text-amber-300 ring-1 ring-inset ring-amber-400/20",
        danger: "bg-red-400/10 text-red-300 ring-1 ring-inset ring-red-400/20",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
