import { createClerkClient } from "@clerk/backend";
import { gmail, type gmail_v1 } from "@googleapis/gmail";
import { OAuth2Client } from "google-auth-library";
import { env } from "../env";
import { GMAIL_READONLY_SCOPE } from "./constants";

export { GMAIL_READONLY_SCOPE };

export class GmailAuthError extends Error {
  public readonly code: string;

  constructor(message: string, code = "GMAIL_AUTH_ERROR") {
    super(message);
    this.name = "GmailAuthError";
    this.code = code;
  }
}

export function isGmailAuthError(err: unknown): boolean {
  if (err instanceof GmailAuthError) {
    return true;
  }
  if (typeof err === "object" && err !== null) {
    const record = err as Record<string, unknown>;
    const response =
      typeof record.response === "object" && record.response !== null
        ? (record.response as Record<string, unknown>)
        : undefined;

    const rawStatus = record.status ?? record.code ?? response?.status;
    const status =
      typeof rawStatus === "number"
        ? rawStatus
        : typeof rawStatus === "string"
          ? Number(rawStatus)
          : undefined;

    if (status === 401 || status === 403) {
      return true;
    }

    const message =
      typeof record.message === "string" ? record.message.toLowerCase() : "";
    if (
      message.includes("invalid_grant") ||
      message.includes("invalid credentials") ||
      message.includes("insufficient authentication scopes")
    ) {
      return true;
    }
  }
  return false;
}

const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY });

/**
 * Retrieves the user's Google OAuth access token from Clerk and returns
 * a read-only Gmail v1 client. Throws `GmailAuthError` if the token is
 * missing, expired, or lacks read-only Gmail access.
 */
export async function createGmailClientForUser(
  clerkId: string
): Promise<gmail_v1.Gmail> {
  let accessToken: string | undefined;
  let scopes: string[] = [];

  try {
    const response = await clerk.users.getUserOauthAccessToken(
      clerkId,
      "google"
    );
    const firstToken = response.data[0];
    accessToken = firstToken?.token;
    scopes = firstToken?.scopes ?? [];
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to retrieve Google token";
    throw new GmailAuthError(message, "CLERK_OAUTH_ERROR");
  }

  if (!accessToken) {
    throw new GmailAuthError(
      "No Google OAuth access token found for user",
      "MISSING_TOKEN"
    );
  }

  if (scopes.length > 0 && !scopes.includes(GMAIL_READONLY_SCOPE)) {
    throw new GmailAuthError(
      "Google OAuth token is missing gmail.readonly scope",
      "MISSING_SCOPE"
    );
  }

  const oauth2Client = new OAuth2Client();
  oauth2Client.setCredentials({ access_token: accessToken });

  return gmail({ version: "v1", auth: oauth2Client });
}
