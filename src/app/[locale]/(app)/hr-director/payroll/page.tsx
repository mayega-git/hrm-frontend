import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { PayrollRunsSummary } from "@/components/payroll/payroll-runs-summary";
import { hasPermission } from "@ksm/shared/server/permissions";
import { readSession } from "@ksm/shared/server/session";

export default async function HrDirectorPayrollPage({
  params,
}: PageProps<"/[locale]/hr-director/payroll">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await readSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "hrm:payroll:read")) redirect("/hr-director/dashboard");

  return <PayrollRunsSummary />;
}
