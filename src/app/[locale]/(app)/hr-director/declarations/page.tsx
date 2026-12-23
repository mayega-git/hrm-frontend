import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { DeclarationsQueue } from "@/components/declarations/declarations-queue";
import { hasPermission } from "@ksm/shared/server/permissions";
import { readSession } from "@ksm/shared/server/session";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await readSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "hrm:declaration:read")) redirect("/hr-director/dashboard");
  return <DeclarationsQueue />;
}
