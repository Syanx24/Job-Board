import { Plus_Jakarta_Sans } from "next/font/google";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { LandingNavbar } from "@/components/landing/landing-navbar";
import { HeroSection } from "@/components/landing/hero-section";
import { HowItWorks } from "@/components/landing/how-it-works";
import { DemoBoard } from "@/components/landing/demo-board";
import { ClosingCtaSection } from "@/components/landing/closing-cta-section";
import { LandingFooter } from "@/components/landing/landing-footer";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export default async function HomePage() {
  const { userId } = await auth();

  if (userId) {
    redirect("/board");
  }

  return (
    <div
      className={`${plusJakarta.className} min-h-screen bg-[#FDFBF7] text-[#111827] antialiased selection:bg-[#FEF08A] selection:text-[#111827]`}
    >
      <div className="relative mx-auto flex min-h-screen max-w-[1440px] flex-col overflow-x-clip bg-[#FDFBF7]">
        <LandingNavbar />

        <main className="flex-1 pt-16">
          <HeroSection />

          <HowItWorks />

          <DemoBoard />

          {/* Final CTA */}
          <ClosingCtaSection />
        </main>

        {/* Footer */}
        <LandingFooter />
      </div>
    </div>
  );
}
