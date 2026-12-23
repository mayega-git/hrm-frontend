import { setRequestLocale } from "next-intl/server";

import { KpiDashboard } from "@/components/kpi/kpi-dashboard";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <KpiDashboard variant="analytics" />;
}
