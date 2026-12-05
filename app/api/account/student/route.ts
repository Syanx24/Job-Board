import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/db/auth";
import { setUserIsStudent } from "@/lib/db/queries";
import { logger } from "@/lib/logger";

const updateStudentSchema = z
  .object({
    isStudent: z.boolean(),
  })
  .strict();

export async function GET() {
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const user = await requireAuthenticatedUser();
    return NextResponse.json({ isStudent: user.isStudent });
  } catch (err) {
    logger.error("api.account.student_get_failed", {
      clerkId,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Failed to load student setting" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  try {
    const user = await requireAuthenticatedUser();
    const isStudent = await setUserIsStudent(user.id, parsed.data.isStudent);

    logger.info("api.account.student_updated", {
      userId: user.id,
      isStudent,
    });

    return NextResponse.json({ isStudent });
  } catch (err) {
    logger.error("api.account.student_patch_failed", {
      clerkId,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Failed to update student setting" },
      { status: 500 }
    );
  }
}
