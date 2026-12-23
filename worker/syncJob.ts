export const SYNC_QUEUE_NAME = "gmail-sync";

export interface SyncJobData {
  userId: string;
  lookbackDays?: number;
  maxEmails?: number;
}
