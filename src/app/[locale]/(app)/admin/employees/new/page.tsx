import { setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";

import { EmployeeCreateForm } from "@/components/employees/employee-create-form";
import { readSession } from "@ksm/shared/server/session";

export default async function Page({ params }: PageProps<"/[locale]/admin/employees/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Même droit que la route qui reçoit le formulaire (POST /api/admin/employees).
  const session = await readSession();
  if (!session?.user.permissions?.some((p) => p.split("#")[0] === "tenant:admin")) redirect("/admin/employees");
  return <EmployeeCreateForm direct />;
}
