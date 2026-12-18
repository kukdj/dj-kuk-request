import { cn } from "@/lib/utils";

export function Equalizer({ className, bars = 4 }: { className?: string; bars?: number }) {
  return (
    <span className={cn("inline-flex h-4 items-end gap-[3px]", className)} aria-hidden>
      {Array.from({ length: bars }).map((_, i) => (
        <span
          key={i}
          className="w-[3px] origin-bottom animate-eq rounded-full bg-current"
          style={{ height: "100%", animationDelay: `${i * 0.17}s` }}
        />
      ))}
    </span>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-display font-bold tracking-tight", className)}>
      <span className="relative grid size-8 place-items-center rounded-full bg-white text-black">
        <span className="absolute inset-[5px] rounded-full border border-black/20" />
        <span className="size-1.5 rounded-full bg-black" />
      </span>
      {!compact && (
        <span className="leading-none">
          DJ KUK <span className="font-medium text-zinc-400">REQUEST</span>
        </span>
      )}
    </span>
  );
}
