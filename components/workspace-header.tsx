"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Settings2, SquareKanban } from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { ClerkUserButton } from "./clerk-user-button";

export function WorkspaceHeader() {
  const path = usePathname();
  return (
    <header className="workspace-header">
      <div>
        <BrandLogo href="/board" iconSize={30} />
        <nav aria-label="Workspace">
          <Link href="/board" aria-current={path === "/board" ? "page" : undefined}>
            <SquareKanban size={17}/> Board
          </Link>
          <Link href="/settings" aria-current={path === "/settings" ? "page" : undefined}>
            <Settings2 size={17}/> Settings
          </Link>
        </nav>
        <ClerkUserButton />
      </div>
    </header>
  );
}
