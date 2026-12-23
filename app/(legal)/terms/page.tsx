import Link from "next/link";

export const metadata = { title: "Terms of use | Job Board" };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of use</h1>
      <h2>Using Job Board</h2>
      <p>Job Board helps you track applications from Gmail. Only connect an account you’re authorized to use. Keep your sign-in details private and respect the sync limits shown in the app.</p>
      <h2>Check important updates</h2>
      <p>Job Board is in private beta. Syncs can be delayed, and AI can miss a message or misread its stage or date. Check the original email before acting on an interview, deadline or offer. You can correct cards on the board.</p>
      <h2>Your account</h2>
      <p>Your board is for tracking applications. Moving or deleting a card won’t contact a recruiter or change your email. You can disconnect Gmail or delete your saved data in Settings. Our <Link href="/privacy">privacy page</Link> explains how sync works.</p>
    </>
  );
}
