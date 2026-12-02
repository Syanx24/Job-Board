import { describe, expect, it } from "vitest";
import type { gmail_v1 } from "@googleapis/gmail";
import {
  cleanEmailBody,
  MAX_BODY_CHARS,
  MAX_SNIPPET_CHARS,
  parseEmail,
} from "../lib/gmail/parseEmail";

function toBase64Url(text: string): string {
  return Buffer.from(text, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

describe("parseEmail", () => {
  it("extracts headers, prefers text/plain over text/html, and decodes base64url", () => {
    const message: gmail_v1.Schema$Message = {
      id: "msg-123",
      threadId: "thread-456",
      snippet: "Thanks for applying to Acme Corp!",
      payload: {
        mimeType: "multipart/alternative",
        headers: [
          { name: "From", value: "Recruiting <jobs@acme.com>" },
          { name: "Subject", value: "Your application to Acme Corp" },
          { name: "Date", value: "Sun, 29 Nov 2026 10:00:00 +0000" },
        ],
        parts: [
          {
            mimeType: "text/plain",
            body: {
              data: toBase64Url(
                "Hi there,\n\nWe received your application for Senior Engineer.\n\n--\nAcme Recruiting Team"
              ),
            },
          },
          {
            mimeType: "text/html",
            body: {
              data: toBase64Url("<p>HTML version should not be preferred</p>"),
            },
          },
        ],
      },
    };

    const parsed = parseEmail(message);

    expect(parsed.messageId).toBe("msg-123");
    expect(parsed.threadId).toBe("thread-456");
    expect(parsed.sender).toBe("Recruiting <jobs@acme.com>");
    expect(parsed.subject).toBe("Your application to Acme Corp");
    expect(parsed.date).toBe("Sun, 29 Nov 2026 10:00:00 +0000");
    expect(parsed.body).toBe(
      "Hi there,\n\nWe received your application for Senior Engineer."
    );
    expect(parsed.snippet).toBe("Thanks for applying to Acme Corp!");
  });

  it("falls back to text/html and strips HTML tags when text/plain is absent", () => {
    const message: gmail_v1.Schema$Message = {
      id: "msg-html",
      threadId: "thread-html",
      payload: {
        mimeType: "text/html",
        headers: [{ name: "Subject", value: "Interview Invite" }],
        body: {
          data: toBase64Url(
            "<div><p>Hello!</p><p>We would like to schedule an interview.</p></div>"
          ),
        },
      },
    };

    const parsed = parseEmail(message);

    expect(parsed.body).toContain("Hello!");
    expect(parsed.body).toContain("We would like to schedule an interview.");
    expect(parsed.body).not.toContain("<p>");
    expect(parsed.body).not.toContain("<div>");
  });

  it("strips quoted replies and signatures", () => {
    const raw = [
      "Sounds great, see you Tuesday at 2pm!",
      "",
      "> Earlier quoted line",
      "On Mon, Nov 28, 2026 at 9:00 AM Recruiter <r@co.com> wrote:",
      "> Can you do Tuesday?",
    ].join("\n");

    expect(cleanEmailBody(raw)).toBe("Sounds great, see you Tuesday at 2pm!");
  });

  it("truncates body to 2000 chars and snippet to 200 chars", () => {
    const longBody = "A".repeat(3500);
    const longSnippet = "B".repeat(400);

    const message: gmail_v1.Schema$Message = {
      id: "msg-long",
      threadId: "thread-long",
      snippet: longSnippet,
      payload: {
        mimeType: "text/plain",
        headers: [],
        body: { data: toBase64Url(longBody) },
      },
    };

    const parsed = parseEmail(message);

    expect(parsed.body.length).toBe(MAX_BODY_CHARS);
    expect(parsed.snippet.length).toBe(MAX_SNIPPET_CHARS);
  });
});
