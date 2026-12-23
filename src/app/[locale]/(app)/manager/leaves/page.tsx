import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { LeavesQueue } from "@/components/leaves/leaves-queue";
import { hasPermission } from "@ksm/shared/server/permissions";
import { readSession } from "@ksm/shared/server/session";

export default async function ManagerLeavesPage({
  params,
}: PageProps<"/[locale]/manager/leaves">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await readSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "hrm:leave:approve") && !hasPermission(session, "hrm:leave:read")) {
    redirect("/manager/dashboard");
  }
  return <LeavesQueue />;
}
