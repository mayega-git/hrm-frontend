import { setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";

import { EmployeeCreateForm } from "@/components/employees/employee-create-form";
import { hasPermission } from "@ksm/shared/server/permissions";
import { readSession } from "@ksm/shared/server/session";

export default async function HrDirectorNewEmployeePage({
  params,
}: PageProps<"/[locale]/hr-director/employees/new">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const session = await readSession();
  if (!session) redirect("/login");
  if (!hasPermission(session, "hrm:employee:create") && !hasPermission(session, "hrm:recruitment:create")) {
    redirect("/hr-director/dashboard");
  }

  return <EmployeeCreateForm />;
}
