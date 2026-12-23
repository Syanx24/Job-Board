import { Suspense } from "react";
import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "./tailwind.css";
import "./base.css";

export const metadata: Metadata = {
  title: "Job Board — Job Application Tracker",
  description: "Track your job applications automatically from Gmail with an AI-powered Kanban board.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <Suspense fallback={null}>
          <ClerkProvider appearance={{ variables: {
            colorPrimary: "#002FA7",
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
          } }}>{children}</ClerkProvider>
        </Suspense>
      </body>
    </html>
  );
}
