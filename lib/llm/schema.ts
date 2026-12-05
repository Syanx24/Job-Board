import { z } from "zod";

export const DATE_KINDS = ["scheduled", "deadline", "none"] as const;
export type DateKind = (typeof DATE_KINDS)[number];

export const EMAIL_KINDS = [
  "application_update",
  "campus_opportunity",
  "not_job_related",
] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];

export const emailClassificationSchema = z.object({
  is_job_related: z.boolean(),
  company: z.string().nullable(),
  role: z.string().nullable(),
  status: z
    .enum(["applied", "assessment", "interview", "offer", "rejected"])
    .nullable(),
  confidence: z.number().min(0).max(1),
  date_phrase: z.string().nullable(),
  time_phrase: z.string().nullable(),
  timezone_phrase: z.string().nullable(),
  date_kind: z.enum(DATE_KINDS),
  email_kind: z.enum(EMAIL_KINDS).optional(),
});

export const studentEmailClassificationSchema = emailClassificationSchema.extend({
  status: z
    .enum([
      "campus_drive",
      "applied",
      "assessment",
      "interview",
      "offer",
      "rejected",
    ])
    .nullable(),
});

export type EmailClassification = z.infer<typeof emailClassificationSchema>;
export type StudentEmailClassification = z.infer<
  typeof studentEmailClassificationSchema
>;
