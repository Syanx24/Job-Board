import Link from "next/link";
import { cn } from "@/lib/utils";

interface BrandIconProps {
  className?: string;
  size?: number;
}

export function BrandIcon({ className, size = 30 }: BrandIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 148 132"
      width={size}
      height={size * (132 / 148)}
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      {/* Chevron 1: Soft Light Blue */}
      <path
        d="M 23 26 L 57 66 L 23 106"
        stroke="#9DB8FF"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Chevron 2: Vibrant Blue */}
      <path
        d="M 55 26 L 89 66 L 55 106"
        stroke="#4F7BFF"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Chevron 3: Deep Royal Blue */}
      <path
        d="M 87 26 L 121 66 L 87 106"
        stroke="#1A2BFF"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface BrandLogoProps {
  href?: string;
  className?: string;
  iconSize?: number;
  showSubtitle?: boolean;
  subtitleText?: string;
  textClassName?: string;
}

export function BrandLogo({
  href,
  className,
  iconSize = 30,
  showSubtitle = false,
  subtitleText = "Your inbox, turned into a pipeline",
  textClassName,
}: BrandLogoProps) {
  const content = (
    <div className={cn("group flex items-center gap-2.5 select-none", className)}>
      <BrandIcon size={iconSize} />
      <div className="flex flex-col justify-center leading-none">
        <span
          className={cn(
            "text-xl font-bold tracking-tight text-[#111827]",
            textClassName
          )}
        >
          Job <span className="text-[#1A2BFF]">Board</span>
        </span>
        {showSubtitle && (
          <span className="mt-1 text-xs font-medium text-[#6B7280]">
            {subtitleText}
          </span>
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="inline-flex focus:outline-hidden">
        {content}
      </Link>
    );
  }

  return content;
}

