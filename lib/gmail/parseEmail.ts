import type { gmail_v1 } from "@googleapis/gmail";

export const MAX_BODY_CHARS = 2000;
export const MAX_SNIPPET_CHARS = 200;

export interface ParsedEmail {
  messageId: string;
  threadId: string;
  sender: string;
  subject: string;
  date: string;
  body: string;
  snippet: string;
}

function decodeBase64Url(encoded: string): string {
  const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padding = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padding), "base64").toString(
    "utf8"
  );
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<blockquote\b[^>]*>[\s\S]*?<\/blockquote>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function extractPartBody(
  part: gmail_v1.Schema$MessagePart | undefined,
  mimeType: "text/plain" | "text/html"
): string | null {
  if (!part || part.filename) {
    return null;
  }

  if (part.mimeType === mimeType && part.body?.data) {
    const decoded = decodeBase64Url(part.body.data);
    if (decoded.trim()) return decoded;
  }

  if (part.parts) {
    for (const child of part.parts) {
      const found = extractPartBody(child, mimeType);
      if (found !== null) {
        return found;
      }
    }
  }

  return null;
}

function getHeader(
  headers: gmail_v1.Schema$MessagePartHeader[] | undefined,
  name: string
): string {
  const target = name.toLowerCase();
  const match = headers?.find((h) => h.name?.toLowerCase() === target);
  return match?.value?.trim() ?? "";
}

/**
 * Strips quoted replies (e.g. `On ... wrote:`, `> ...`, `-----Original Message-----`)
 * and standard email signatures (`-- ` delimiter).
 */
export function cleanEmailBody(raw: string): string {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const kept: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    if (
      trimmed === "--" ||
      trimmed === "-- " ||
      /^-{5,}\s*Original Message\s*-{5,}$/i.test(trimmed) ||
      /^On .+ wrote:$/i.test(trimmed)
    ) {
      break;
    }

    if (trimmed.startsWith(">")) {
      continue;
    }

    kept.push(line);
  }

  return kept
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseEmail(message: gmail_v1.Schema$Message): ParsedEmail {
  const messageId = message.id ?? "";
  const threadId = message.threadId ?? "";
  const headers = message.payload?.headers;

  const sender = getHeader(headers, "From");
  const subject = getHeader(headers, "Subject");
  const dateHeader = getHeader(headers, "Date");
  const internalDate = new Date(Number(message.internalDate));
  const date = Number.isFinite(Date.parse(dateHeader))
    ? dateHeader
    : message.internalDate && Number.isFinite(internalDate.getTime())
      ? internalDate.toISOString()
      : "";

  const plainText = extractPartBody(message.payload, "text/plain");
  const htmlText =
    plainText === null ? extractPartBody(message.payload, "text/html") : null;

  const rawBody =
    plainText ?? (htmlText !== null ? stripHtmlTags(htmlText) : "");
  const cleaned = cleanEmailBody(rawBody).replace(/[ \t]+/g, " ");
  const body = cleaned.slice(0, MAX_BODY_CHARS);

  const rawSnippet = (message.snippet ?? cleaned).replace(/\s+/g, " ").trim();
  const snippet = rawSnippet.slice(0, MAX_SNIPPET_CHARS);

  return {
    messageId,
    threadId,
    sender,
    subject,
    date,
    body,
    snippet,
  };
}
