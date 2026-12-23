import type { ParsedEmail } from "../gmail/parseEmail";
import type { StudentEmailClassification as Classification } from "./schema";

const noDate = {
  date_kind: "none" as const,
  date_phrase: null,
  time_phrase: null,
  timezone_phrase: null,
};

function unrelated(): Classification {
  return {
    is_job_related: false,
    email_kind: "not_job_related",
    company: null,
    role: null,
    status: null,
    confidence: 1,
    ...noDate,
  };
}

// Only suppress obvious bulk mail. A job board can also send real updates.
export function detectBulkMail(email: ParsedEmail): Classification | null {
  const digest = /\b(?:jobs? alerts?|jobs? matching your|recommended jobs|jobs? for you|weekly jobs? digest|\d+ new .{0,70}\bjobs)\b/i;
  const update = /\b(?:your application|you applied|thank you for applying|your (?:interview|assessment)|offer letter)\b/i;
  return digest.test(email.subject) && !update.test(email.subject + " " + email.body)
    ? unrelated()
    : null;
}

// Prefer explicit, personal decisions over mentions of earlier stages. Avoid
// using a single keyword (e.g. "offer", "interview") to override the model.
function explicitDecision(body: string) {
  const text = body.replace(/\s+/g, " ").replaceAll("’", "'");
  const rejection = /\b(?:we (?:will not|won't|are unable to|have decided not to) (?:be )?(?:mov(?:e|ing) forward|proceed(?:ing)?) with your (?:application|candidacy)|your application (?:was|has been) (?:rejected|unsuccessful|declined)|we have decided to (?:move forward|proceed) with other candidates)\b/i;
  const offer = /\b(?:we are|we're) (?:pleased|delighted|excited|happy) to offer you (?:the|a|an) (?:position|role|internship|job)\b/i;
  const rejected = rejection.test(text);
  const offered = offer.test(text);
  if (rejected && offered) return null;
  if (rejected) return "rejected";
  if (offered) return "offer";
  const task = /\b(?:please complete|you (?:are invited|have been invited) to (?:take|complete)) (?:your |the |an? )?(?:online |technical |coding |take-home ){0,3}(?:test|assessment|challenge|assignment)\b/i;
  const live = /\b(?:please (?:schedule|book) your|we (?:would like to|are pleased to) invite you (?:to|for) (?:a|an)) (?:technical |video |phone |final )?interview\b/i;
  if (task.test(text) && !live.test(text)) return "assessment";
  if (live.test(text) && !task.test(text)) return "interview";
  return null;
}

export function reconcileClassification(
  email: ParsedEmail,
  data: Classification,
  isStudent: boolean
): Classification {
  if (!data.is_job_related || data.email_kind === "not_job_related") return unrelated();

  const text = email.subject + " " + email.body;
  const groupNotice = isStudent &&
    /\b(?:shortlisted students|following (?:students|candidates)|list of shortlisted|(?:multiple|several|three|four) companies)\b/i.test(text);
  const campus = isStudent && (data.email_kind === "campus_opportunity" || data.status === "campus_drive");
  const decision = campus || groupNotice ? null : explicitDecision(email.body);
  const status = decision ?? data.status;
  const offerEvidence = /\b(?:offer letter|job offer|employment offer|offer of employment|your offer|offer you|accept (?:our|the) offer|appointment letter|formal offer|internship offer)\b/i;
  const uncertain = groupNotice || (campus && status !== "campus_drive") ||
    (status === "offer" && !offerEvidence.test(text));
  const dated = status === "interview" || status === "assessment" || status === "campus_drive";
  return {
    ...data,
    company: data.company?.trim() || null,
    role: data.role?.trim() || null,
    email_kind: campus ? "campus_opportunity" : "application_update",
    confidence: uncertain ? Math.min(data.confidence, 0.6) : data.confidence,
    status,
    ...(!dated || uncertain || status !== data.status || data.date_kind === "none" || !data.date_phrase ? noDate : {}),
  };
}
