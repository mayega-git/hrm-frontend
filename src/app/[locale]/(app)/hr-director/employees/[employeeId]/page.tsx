import { setRequestLocale } from "next-intl/server";

import { EmployeeDetail } from "@/components/employees/employee-detail";

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; employeeId: string }>;
}) {
  const { locale, employeeId } = await params;
  setRequestLocale(locale);
  return <EmployeeDetail employeeId={employeeId} />;
}
