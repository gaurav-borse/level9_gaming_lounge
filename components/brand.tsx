import { BRAND } from "@/lib/brand";

/** The Level 9 logo on its own dark plate, so it looks right in both themes. */
export function Brand({ className = "" }: { className?: string }) {
  return (
    <div className={`overflow-hidden rounded-xl bg-plate ring-1 ring-black/10 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={BRAND.logo.banner} alt={BRAND.name} className="h-auto w-full object-contain" />
    </div>
  );
}
