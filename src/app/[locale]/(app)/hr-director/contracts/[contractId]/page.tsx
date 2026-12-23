import { setRequestLocale } from "next-intl/server";

import { ContractDetail } from "@/components/contracts/contract-detail";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; contractId: string }>;
  searchParams: Promise<{ employeeId?: string; from?: string }>;
}) {
  const { locale, contractId } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  return (
    <ContractDetail
      contractId={contractId}
      employeeId={sp.employeeId ?? ""}
      fromEmployee={sp.from === "employee"}
    />
  );
}
