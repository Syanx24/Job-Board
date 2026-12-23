import Link from "next/link";

export const metadata = { title: "Privacy | Job Board" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy</h1>
      <h2>What we access</h2>
      <p>Clerk handles sign-in and the connection to your Google account. When you sync, Job Board uses read-only Gmail access to find and read possible job updates. It can’t send, edit or delete your email.</p>
      <h2>How we process email</h2>
      <p>For classification, we send the sender, subject, date, and up to 2,000 characters of message text to Google Gemini. It identifies the company, role, stage and relevant dates. Student mode also looks for campus recruitment notices.</p>
      <h2>What we keep</h2>
      <p>We store your account identifier, settings, sync history, message and thread identifiers, sender, subject, snippets of up to 200 characters, extracted details and your corrections. Job Board doesn’t store full email bodies in its database.</p>
      <h2>Your choices</h2>
      <p>You can disconnect Gmail or delete your saved Job Board data in <Link href="/settings">Settings</Link>. Deleting a board card leaves the sync record in place to prevent duplicates. Disconnecting leaves saved data in place. You can also revoke access in your <a href="https://myaccount.google.com/permissions">Google Account</a>.</p>
    </>
  );
}
