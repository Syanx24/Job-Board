import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import { ClerkUserButton } from "@/components/clerk-user-button";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { userId } = await auth();

  if (!userId) {
    redirect("/sign-in");
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FDFBF7] text-[#111827]">
      <header className="sticky top-0 z-30 border-b border-[#EFECE3]/90 bg-[#FDFBF7]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-6 sm:px-10">
          <div className="flex items-center gap-7">
            <BrandLogo href="/board" iconSize={30} />
            <nav className="flex items-center gap-6 text-sm font-medium text-[#6B7280]">
              <Link
                href="/board"
                className="transition-colors hover:text-[#1D4ED8]"
              >
                Board
              </Link>
              <Link
                href="/settings"
                className="transition-colors hover:text-[#1D4ED8]"
              >
                Settings
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <ClerkUserButton size="header" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-7 sm:px-8">
        {children}
      </main>
    </div>
  );
}
