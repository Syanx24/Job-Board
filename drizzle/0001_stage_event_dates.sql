CREATE TABLE IF NOT EXISTS "application_stage_dates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL REFERENCES "public"."applications"("id") ON DELETE cascade,
	"user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE cascade,
	"stage" "application_status" NOT NULL,
	"event_at" timestamp with time zone NOT NULL,
	"has_time" boolean DEFAULT false NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_stage_dates_stage_check" CHECK ("stage" IN ('assessment', 'interview')),
	CONSTRAINT "application_stage_dates_source_check" CHECK ("source" IN ('email', 'user'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "application_stage_dates_app_stage_idx" ON "application_stage_dates" USING btree ("application_id","stage");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "application_stage_dates_user_idx" ON "application_stage_dates" USING btree ("user_id");
