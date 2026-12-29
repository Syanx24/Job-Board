import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./tailwind.css";
import "./base.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });

export const metadata: Metadata = {
  title: "Job Board — Job Application Tracker",
  description: "Track your job applications automatically from Gmail with an AI-powered Kanban board.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${mono.variable} ${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Suspense fallback={null}>
          <ClerkProvider appearance={{ variables: {
            colorPrimary: "#1D4ED8",
            fontFamily: "var(--face)",
          } }}>{children}</ClerkProvider>
        </Suspense>
      </body>
    </html>
  );
}
