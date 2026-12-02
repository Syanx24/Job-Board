import { Suspense } from "react";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center p-6">
      <Suspense fallback={null}>{children}</Suspense>
    </main>
  );
}
