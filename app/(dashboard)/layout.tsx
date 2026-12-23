import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { WorkspaceHeader } from "@/components/workspace-header";
import "./workspace.css";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <>
      <WorkspaceHeader />
      <main className="workspace-main">{children}</main>
    </>
  );
}
