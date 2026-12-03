import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import { BrandLogo } from "@/components/brand-logo";
import { SIGN_IN_ENABLED } from "@/lib/auth-flags";

export default function SignUpPage() {
  if (SIGN_IN_ENABLED) {
    return <SignUp forceRedirectUrl="/board" />;
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-y-auto bg-[#FDFBF7] p-4 text-[#111827] sm:p-6">
      <div className="w-full max-w-md rounded-2xl border border-[#EFECE3] bg-white p-5 text-center shadow-[0_24px_60px_-15px_rgba(17,24,39,0.12)] sm:p-8">
        <div className="mb-5 flex justify-center">
          <BrandLogo href="/" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-[#111827]">
          Coming soon...
        </h1>
        <p className="mt-2 text-balance text-sm leading-relaxed text-[#6B7280]">
          Job Board is invite-only right now. Sign-ups are temporarily disabled
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            href="/"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#E5E7EB] bg-white px-6 text-sm font-medium text-[#111827] transition-colors hover:bg-[#FAF7F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] sm:w-auto"
          >
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
