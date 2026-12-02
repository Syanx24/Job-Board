"use client";

import { UserButton } from "@clerk/nextjs";
import { cn } from "@/lib/utils";

type ClerkUserButtonSize = "header" | "card";

const SIZE_CONFIG: Record<
  ClerkUserButtonSize,
  { wrapper: string; avatar: string }
> = {
  header: {
    wrapper: "h-10 w-10",
    avatar: "h-9 w-9",
  },
  card: {
    wrapper: "h-12 w-12",
    avatar: "h-10 w-10",
  },
};

const HIDE_PROFILE_IMAGE_UPLOAD_ELEMENTS = {
  avatarImageActions: "hidden",
  avatarImageActionsUpload: "hidden",
  avatarImageActionsRemove: "hidden",
  fileDropAreaBox: "hidden",
} as const;

interface ClerkUserButtonProps {
  size?: ClerkUserButtonSize;
  className?: string;
}

export function ClerkUserButton({
  size = "header",
  className,
}: ClerkUserButtonProps) {
  const { wrapper, avatar } = SIZE_CONFIG[size];

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-visible leading-none",
        wrapper,
        className
      )}
    >
      <UserButton
        appearance={{
          elements: {
            rootBox: cn("flex items-center justify-center overflow-visible", avatar),
            userButtonBox: cn("flex items-center justify-center overflow-visible", avatar),
            userButtonTrigger: cn(
              "rounded-full overflow-visible focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FDFBF7]",
              avatar
            ),
            userButtonAvatarBox: cn("overflow-hidden rounded-full", avatar),
          },
        }}
        userProfileProps={{
          appearance: {
            elements: HIDE_PROFILE_IMAGE_UPLOAD_ELEMENTS,
          },
        }}
      />
    </div>
  );
}
