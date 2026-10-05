/** The cafe's logo if one is set, otherwise its name in the display font. */
export function Brand({ name, logo, className = "" }: { name: string; logo: string; className?: string }) {
  if (!logo) return <span className={`font-display text-2xl font-bold tracking-wide ${className}`}>{name}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/brand/logo?v=${encodeURIComponent(logo)}`} alt={name} className={`h-auto w-full object-contain ${className}`} />;
}
