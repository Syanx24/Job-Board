"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { SIGN_IN_ENABLED } from "@/lib/auth-flags";
import { SignInDisabledDialog } from "./sign-in-disabled-dialog";

export function AccessLink({ children, href = "/sign-up", className }: {
  children: ReactNode;
  href?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  if (SIGN_IN_ENABLED) return <Link href={href} className={className}>{children}</Link>;

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{children}</button>
      <SignInDisabledDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
