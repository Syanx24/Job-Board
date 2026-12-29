import Link from "next/link";

export function BrandIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size * 132 / 148} viewBox="0 0 148 132" fill="none"
      strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M23 26 57 66 23 106" stroke="#9DB8FF"/>
      <path d="M55 26 89 66 55 106" stroke="#4F7BFF"/>
      <path d="M87 26 121 66 87 106" stroke="#1A2BFF"/>
    </svg>
  );
}

export function BrandLogo({ href = "/", iconSize }: { href?: string; iconSize?: number }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-[22px] font-extrabold leading-none tracking-tight whitespace-nowrap max-sm:text-xl">
      <BrandIcon size={iconSize} />
      <span>Job <span className="text-[#1A2BFF]">Board</span></span>
    </Link>
  );
}
