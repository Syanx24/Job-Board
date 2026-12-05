ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_student" boolean;
--> statement-breakpoint
ALTER TYPE "public"."application_status" ADD VALUE IF NOT EXISTS 'campus_drive' BEFORE 'applied';
--> statement-breakpoint
ALTER TABLE "application_stage_dates" DROP CONSTRAINT IF EXISTS "application_stage_dates_stage_check";
--> statement-breakpoint
ALTER TABLE "application_stage_dates" ADD CONSTRAINT "application_stage_dates_stage_check" CHECK ("stage" IN ('campus_drive', 'assessment', 'interview'));
