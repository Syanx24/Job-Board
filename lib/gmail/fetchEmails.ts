import type { gmail_v1 } from "@googleapis/gmail";
import { GmailAuthError, isGmailAuthError } from "./client";

export const DEFAULT_LOOKBACK_DAYS = 30;
export const MIN_LOOKBACK_DAYS = 1;
export const MAX_LOOKBACK_DAYS = 365;
export const DEFAULT_MAX_EMAILS_PER_SYNC = 50;
export const MAX_ALLOWED_EMAILS_PER_SYNC = 50;

export function clampLookbackDays(days?: number): number {
  if (days === undefined || !Number.isFinite(days)) {
    return DEFAULT_LOOKBACK_DAYS;
  }
  return Math.min(
    Math.max(Math.trunc(days), MIN_LOOKBACK_DAYS),
    MAX_LOOKBACK_DAYS
  );
}

export function clampMaxEmails(maxEmails?: number): number {
  if (maxEmails === undefined || !Number.isFinite(maxEmails)) {
    return DEFAULT_MAX_EMAILS_PER_SYNC;
  }
  return Math.min(Math.max(Math.trunc(maxEmails), 1), MAX_ALLOWED_EMAILS_PER_SYNC);
}

export function buildGmailQuery(
  lookbackDays = DEFAULT_LOOKBACK_DAYS,
  isStudent = false
): string {
  const days = clampLookbackDays(lookbackDays);
  const terms = [
    "application", "interview", "assessment", "shortlisted", "candidacy",
    '"thank you for applying"', '"thanks for applying"', '"regret to inform"',
    '"not moving forward"', '"other candidates"', '"job offer"', '"offer letter"',
    'subject:offer', '"offer of employment"', '"pleased to offer"', '"employment offer"',
    '"coding challenge"', '"coding test"', '"take-home challenge"', '"technical test"',
    '"online test"', '"take-home assignment"', '"phone screen"', '"technical round"',
  ];
  if (isStudent) {
    terms.push("recruitment", "placement", '"campus drive"', '"hiring drive"', '"upcoming drives"',
      '"registration deadline"', '"last date to apply"', '"eligible students"');
  }
  return `newer_than:${days}d -in:sent -in:drafts (${terms.join(" OR ")})`;
}

export const DEFAULT_GMAIL_QUERY = buildGmailQuery(DEFAULT_LOOKBACK_DAYS);

export interface FetchEmailsOptions {
  historyId?: string | null;
  lookbackDays?: number;
  maxEmails?: number;
  query?: string;
  checkDeadline?: () => void;
  isStudent?: boolean;
  getProcessedMessageIds?: (ids: string[]) => Promise<Set<string>>;
}

export interface FetchEmailsResult {
  messages: gmail_v1.Schema$Message[];
  historyId: string | null;
  mode: "incremental" | "full";
  skippedCount?: number;
}

function isNotFound(err: unknown): boolean {
  const error = err as { status?: number; code?: number; response?: { status?: number } };
  return Number(error?.response?.status ?? error?.status ?? error?.code) === 404;
}

async function fetchMessagesByIds(
  gmailClient: gmail_v1.Gmail,
  ids: string[],
  checkDeadline?: () => void
): Promise<gmail_v1.Schema$Message[]> {
  const messages: gmail_v1.Schema$Message[] = [];
  const batchSize = 5;

  for (let i = 0; i < ids.length; i += batchSize) {
    checkDeadline?.();
    const batch = ids.slice(i, i + batchSize);
    const settled = await Promise.all(
      batch.map(async (id) => {
        try {
          const res = await gmailClient.users.messages.get({
            userId: "me",
            id,
            format: "full",
          });
          return res.data?.id ? res.data : null;
        } catch (err) {
          // A message can be deleted between list and get.
          if (isNotFound(err)) return null;
          if (isGmailAuthError(err)) {
            throw new GmailAuthError(
              "Gmail authentication failed while reading message"
            );
          }
          throw err;
        }
      })
    );

    for (const msg of settled) {
      if (msg) {
        messages.push(msg);
      }
    }
  }

  return messages;
}

// Check IDs in bulk before downloading bodies. A page of already-synced IDs
// must not consume the user's email budget or hide the next page.
async function selectCandidates(
  gmail: gmail_v1.Gmail,
  options: FetchEmailsOptions,
  maxEmails: number,
  query: string
): Promise<FetchEmailsResult> {
  const seen = new Set<string>();
  const ids: string[] = [];
  let skippedCount = 0;

  async function addPage(page: (string | null | undefined)[]) {
    const unique = page.filter((id): id is string => {
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    if (!unique.length) return;
    const processed = await options.getProcessedMessageIds?.(unique);
    for (const id of unique) {
      if (processed?.has(id)) skippedCount++;
      else ids.push(id);
    }
  }

  let pageToken: string | undefined;
  let historyId: string | null = null;
  const startHistoryId = options.historyId;
  const incremental = startHistoryId && options.lookbackDays === undefined && !options.query;
  if (incremental) {
    historyId = startHistoryId;
    do {
      options.checkDeadline?.();
      const { data } = await gmail.users.history.list({
        userId: "me", startHistoryId, historyTypes: ["messageAdded"],
        maxResults: 100, pageToken,
      });
      const records = data.history ?? [];
      const page = records.map(record => (record.messagesAdded ?? [])
        .map(item => item.message)
        .filter(message => !message?.labelIds?.some(label =>
          ["SENT", "DRAFT", "SPAM", "TRASH"].includes(label)))
        .map(message => message?.id));
      await addPage(page.flat());
      pageToken = data.nextPageToken ?? undefined;
      if (ids.length > maxEmails) {
        // Never jump to the mailbox head past an unprocessed message.
        // Replay even a partially consumed history record on the next sync.
        const firstDeferred = ids[maxEmails];
        const index = page.findIndex(record => record.includes(firstDeferred));
        if (index > 0) historyId = records[index - 1].id ?? historyId;
        break;
      }
      historyId = pageToken
        ? records.at(-1)?.id ?? historyId
        : data.historyId ?? historyId;
    } while (pageToken && ids.length < maxEmails);
  } else {
    // Snapshot before searching so new arrivals cannot slip past the cursor.
    const profile = await gmail.users.getProfile({ userId: "me" });
    do {
      options.checkDeadline?.();
      const { data } = await gmail.users.messages.list({
        userId: "me",
        q: query,
        maxResults: pageToken ? 500 : MAX_ALLOWED_EMAILS_PER_SYNC,
        ...(pageToken ? { pageToken } : {}),
      });
      await addPage((data.messages ?? []).map(message => message.id));
      pageToken = data.nextPageToken ?? undefined;
    } while (pageToken && ids.length < maxEmails);
    // A capped search must continue as a search until the backlog is drained.
    if (!pageToken && ids.length <= maxEmails) historyId = profile.data.historyId ?? null;
  }

  const messages = await fetchMessagesByIds(gmail, ids.slice(0, maxEmails), options.checkDeadline);
  return { messages, historyId, mode: incremental ? "incremental" : "full", skippedCount };
}

/**
 * Fetches candidate job-related emails from Gmail, capped at 50 emails per sync.
 * When `lookbackDays` is explicitly provided, uses `newer_than:<days>d` search
 * (deduplicated downstream by `processed_emails`). Otherwise uses incremental
 * `history.list` when `historyId` is available and falls back to limited search
 * if `historyId` is missing or expired (404).
 */
export async function fetchEmails(
  gmailClient: gmail_v1.Gmail,
  options: FetchEmailsOptions = {}
): Promise<FetchEmailsResult> {
  const maxEmails = clampMaxEmails(options.maxEmails);
  const query =
    options.query ??
    buildGmailQuery(
      options.lookbackDays ?? DEFAULT_LOOKBACK_DAYS,
      options.isStudent === true
    );

  try {
    return await selectCandidates(gmailClient, options, maxEmails, query);
  } catch (err) {
    if (options.historyId && options.lookbackDays === undefined && !options.query && isNotFound(err)) {
      return selectCandidates(gmailClient, { ...options, historyId: null }, maxEmails, query);
    }
    throw err;
  }
}
