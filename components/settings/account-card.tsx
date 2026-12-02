"use client";

import { ClerkUserButton } from "@/components/clerk-user-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const ACCOUNT_CARD_TITLE = "Account";
const ACCOUNT_CARD_DESCRIPTION =
  "Signed-in profile linked to your Job Board workspace.";

interface AccountCardProps {
  name: string;
  primaryEmail: string | null;
}

export function AccountCard({ name, primaryEmail }: AccountCardProps) {
  return (
    <Card className="border-[#EFECE3] bg-white shadow-2xs">
      <CardHeader className="pb-3">
        <CardTitle className="text-base text-[#111827]">
          {ACCOUNT_CARD_TITLE}
        </CardTitle>
        <CardDescription className="text-[#4B5563]">
          {ACCOUNT_CARD_DESCRIPTION}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-3.5">
          <ClerkUserButton size="card" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[#111827]">
              {name}
            </p>
            {primaryEmail && (
              <p className="truncate text-xs text-[#4B5563]">{primaryEmail}</p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
