import { Disc3 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Song artwork with a generated vinyl-style fallback. */
export function Artwork({ src, alt, className }: { src: string | null | undefined; alt: string; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- artwork comes from arbitrary DJ-provided hosts
    return <img src={src} alt={alt} loading="lazy" className={cn("aspect-square rounded-xl object-cover", className)} />;
  }
  const hue = [...alt].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <div
      role="img"
      aria-label={alt}
      className={cn("grid aspect-square place-items-center rounded-xl", className)}
      style={{ background: `radial-gradient(circle at 30% 25%, hsl(${hue} 8% 28%), hsl(${hue} 6% 10%) 70%)` }}
    >
      <Disc3 className="size-1/3 text-white/25" strokeWidth={1.25} />
    </div>
  );
}
