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
  if (!isStudent) {
    return `newer_than:${days}d (application OR interview OR "regret to inform" OR offer OR assessment)`;
  }
  return `newer_than:${days}d (application OR interview OR "regret to inform" OR offer OR assessment OR drive OR recruitment OR placement OR campus OR registration OR shortlisted OR "last date" OR eligible)`;
}

export const DEFAULT_GMAIL_QUERY = buildGmailQuery(DEFAULT_LOOKBACK_DAYS);

export interface FetchEmailsOptions {
  historyId?: string | null;
  lookbackDays?: number;
  maxEmails?: number;
  query?: string;
  isStudent?: boolean;
  getProcessedMessageIds?: (ids: string[]) => Promise<Set<string>>;
}

export interface FetchEmailsResult {
  messages: gmail_v1.Schema$Message[];
  historyId: string | null;
  mode: "incremental" | "full";
  skippedCount?: number;
}

function isHistoryTooOldError(err: unknown): boolean {
  if (typeof err === "object" && err !== null) {
    const record = err as Record<string, unknown>;
    const status =
      typeof record.status === "number"
        ? record.status
        : typeof record.code === "number"
          ? record.code
          : undefined;
    return status === 404;
  }
  return false;
}

async function fetchMessagesByIds(
  gmailClient: gmail_v1.Gmail,
  ids: string[]
): Promise<gmail_v1.Schema$Message[]> {
  const messages: gmail_v1.Schema$Message[] = [];
  const batchSize = 5;

  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize);
    const settled = await Promise.all(
      batch.map(async (id) => {
        try {
          const res = await gmailClient.users.messages.get({
            userId: "me",
            id,
            format: "full",
          });
          return res.data ?? null;
        } catch (err) {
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

async function fetchIncremental(
  gmailClient: gmail_v1.Gmail,
  startHistoryId: string,
  maxEmails: number,
  getProcessedMessageIds?: (ids: string[]) => Promise<Set<string>>
): Promise<FetchEmailsResult> {
  const messageIds = new Set<string>();
  let pageToken: string | undefined;
  let latestHistoryId: string | null = startHistoryId;

  do {
    const res = await gmailClient.users.history.list({
      userId: "me",
      startHistoryId,
      historyTypes: ["messageAdded"],
      maxResults: maxEmails,
      pageToken,
    });

    if (res.data.historyId) {
      latestHistoryId = res.data.historyId;
    }

    for (const record of res.data.history ?? []) {
      for (const added of record.messagesAdded ?? []) {
        const id = added.message?.id;
        if (id) {
          messageIds.add(id);
          if (messageIds.size >= maxEmails) {
            break;
          }
        }
      }
      if (messageIds.size >= maxEmails) {
        break;
      }
    }

    pageToken =
      messageIds.size < maxEmails ? (res.data.nextPageToken ?? undefined) : undefined;
  } while (pageToken);

  const allIds = Array.from(messageIds);
  let idsToFetch = allIds;
  let skippedCount = 0;

  if (getProcessedMessageIds && allIds.length > 0) {
    const processedSet = await getProcessedMessageIds(allIds);
    idsToFetch = allIds.filter((id) => !processedSet.has(id));
    skippedCount = allIds.length - idsToFetch.length;
  }

  const messages = await fetchMessagesByIds(gmailClient, idsToFetch);

  return {
    messages,
    historyId: latestHistoryId,
    mode: "incremental",
    skippedCount,
  };
}

async function fetchFull(
  gmailClient: gmail_v1.Gmail,
  query: string,
  maxEmails: number,
  getProcessedMessageIds?: (ids: string[]) => Promise<Set<string>>
): Promise<FetchEmailsResult> {
  const listRes = await gmailClient.users.messages.list({
    userId: "me",
    q: query,
    maxResults: maxEmails,
  });

  const ids = (listRes.data.messages ?? [])
    .map((m) => m.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0)
    .slice(0, maxEmails);

  let idsToFetch = ids;
  let skippedCount = 0;
  if (getProcessedMessageIds && ids.length > 0) {
    const processedSet = await getProcessedMessageIds(ids);
    idsToFetch = ids.filter((id) => !processedSet.has(id));
    skippedCount = ids.length - idsToFetch.length;
  }

  const [profileRes, messages] = await Promise.all([
    gmailClient.users.getProfile({ userId: "me" }),
    fetchMessagesByIds(gmailClient, idsToFetch),
  ]);
  const latestHistoryId = profileRes.data.historyId ?? null;

  return {
    messages,
    historyId: latestHistoryId,
    mode: "full",
    skippedCount,
  };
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

  if (options.historyId && options.lookbackDays === undefined) {
    try {
      return await fetchIncremental(
        gmailClient,
        options.historyId,
        maxEmails,
        options.getProcessedMessageIds
      );
    } catch (err) {
      if (isGmailAuthError(err)) {
        throw new GmailAuthError("Gmail authentication failed during history sync");
      }
      if (!isHistoryTooOldError(err)) {
        throw err;
      }
      // historyId expired (404): fall back to limited full sync
    }
  }

  try {
    return await fetchFull(
      gmailClient,
      query,
      maxEmails,
      options.getProcessedMessageIds
    );
  } catch (err) {
    if (isGmailAuthError(err)) {
      throw new GmailAuthError("Gmail authentication failed during full sync");
    }
    throw err;
  }
}
