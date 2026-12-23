import Link from "next/link";

export function BrandIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none"
      stroke="#002fa7" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m3 7 8 11-8 11" opacity=".38"/>
      <path d="m14 7 8 11-8 11" opacity=".7"/>
      <path d="m25 7 8 11-8 11"/>
    </svg>
  );
}

export function BrandLogo({ href = "/", iconSize }: { href?: string; iconSize?: number }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-[23px] font-bold leading-none tracking-[-.065em] whitespace-nowrap max-sm:text-xl">
      <BrandIcon size={iconSize} />Job Board
    </Link>
  );
}
