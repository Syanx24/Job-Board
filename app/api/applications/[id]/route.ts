import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/db/auth";
import {
  deleteApplicationForUser,
  moveApplicationManually,
  setApplicationStageDate,
} from "@/lib/db/queries";
import { logger } from "@/lib/logger";
import {
  DATED_STAGES,
  parseUserStageDateInput,
} from "@/lib/stageEventDate";
import { APPLICATION_STATUSES } from "@/lib/status";

const moveStatusBodySchema = z
  .object({
    status: z.enum(APPLICATION_STATUSES),
  })
  .strict();

const clearStageDateBodySchema = z
  .object({
    stage: z.enum(DATED_STAGES),
    clear: z.literal(true),
  })
  .strict();

const setStageDateBodySchema = z
  .object({
    stage: z.enum(DATED_STAGES),
    date: z.string().min(1),
    time: z.string().nullable().optional(),
  })
  .strict();

const patchBodySchema = z.union([
  moveStatusBodySchema,
  clearStageDateBodySchema,
  setStageDateBodySchema,
]);

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Invalid application ID" },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsedBody = patchBodySchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  const payload = parsedBody.data;
  if ("date" in payload) {
    const parsedStageDate = parseUserStageDateInput(payload.date, payload.time);
    if (!parsedStageDate) {
      return NextResponse.json(
        { error: "Invalid date or time value" },
        { status: 400 }
      );
    }

    try {
      const user = await requireAuthenticatedUser();
      const updated = await setApplicationStageDate(user.id, parsedId.data, {
        stage: payload.stage,
        eventAt: parsedStageDate.eventAt,
        hasTime: parsedStageDate.hasTime,
      });

      if (!updated) {
        return NextResponse.json(
          { error: "Application not found" },
          { status: 404 }
        );
      }

      logger.info("api.applications.stage_date_set", {
        userId: user.id,
        applicationId: updated.id,
        stage: payload.stage,
        hasTime: parsedStageDate.hasTime,
      });

      return NextResponse.json({ application: updated });
    } catch (err) {
      logger.error("api.applications.patch_failed", {
        clerkId,
        applicationId: parsedId.data,
        reason: err instanceof Error ? err.message : "unknown_error",
      });
      return NextResponse.json(
        { error: "Failed to update application" },
        { status: 500 }
      );
    }
  }

  if ("clear" in payload) {
    try {
      const user = await requireAuthenticatedUser();
      const updated = await setApplicationStageDate(user.id, parsedId.data, {
        stage: payload.stage,
        clear: true,
      });

      if (!updated) {
        return NextResponse.json(
          { error: "Application not found" },
          { status: 404 }
        );
      }

      logger.info("api.applications.stage_date_cleared", {
        userId: user.id,
        applicationId: updated.id,
        stage: payload.stage,
      });

      return NextResponse.json({ application: updated });
    } catch (err) {
      logger.error("api.applications.patch_failed", {
        clerkId,
        applicationId: parsedId.data,
        reason: err instanceof Error ? err.message : "unknown_error",
      });
      return NextResponse.json(
        { error: "Failed to update application" },
        { status: 500 }
      );
    }
  }

  try {
    const user = await requireAuthenticatedUser();
    if (payload.status === "campus_drive" && user.isStudent !== true) {
      return NextResponse.json(
        { error: "Campus Drives is only available in student mode" },
        { status: 400 }
      );
    }

    const updated = await moveApplicationManually(
      user.id,
      parsedId.data,
      payload.status
    );

    if (!updated) {
      return NextResponse.json(
        { error: "Application not found" },
        { status: 404 }
      );
    }

    logger.info("api.applications.manual_move", {
      userId: user.id,
      applicationId: updated.id,
      status: updated.status,
    });

    return NextResponse.json({ application: updated });
  } catch (err) {
    logger.error("api.applications.patch_failed", {
      clerkId,
      applicationId: parsedId.data,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Failed to update application" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Invalid application ID" },
      { status: 400 }
    );
  }

  try {
    const user = await requireAuthenticatedUser();
    const deleted = await deleteApplicationForUser(user.id, parsedId.data);

    if (!deleted) {
      return NextResponse.json(
        { error: "Application not found" },
        { status: 404 }
      );
    }

    logger.info("api.applications.deleted", {
      userId: user.id,
      applicationId: parsedId.data,
    });

    return NextResponse.json({ deleted: true, id: parsedId.data });
  } catch (err) {
    logger.error("api.applications.delete_failed", {
      clerkId,
      applicationId: parsedId.data,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Failed to delete application" },
      { status: 500 }
    );
  }
}
