import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { LandingNavbar } from "@/components/landing/landing-navbar";
import { HeroSection } from "@/components/landing/hero-section";
import { HowItWorks } from "@/components/landing/how-it-works";
import { DemoBoard } from "@/components/landing/demo-board";
import { ClosingCtaSection } from "@/components/landing/closing-cta-section";
import { ClosingFaq } from "@/components/landing/closing-faq";
import { LandingFooter } from "@/components/landing/landing-footer";
import "./landing.css";

export default async function HomePage() {
  const { userId } = await auth();
  if (userId) redirect("/board");

  return (
    <div id="top" className="landing">
      <LandingNavbar />
      <main>
        <HeroSection />
        <HowItWorks />
        <DemoBoard />
        <ClosingFaq />
        <ClosingCtaSection />
      </main>
      <LandingFooter />
    </div>
  );
}
