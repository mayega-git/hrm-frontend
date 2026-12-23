import { headers } from "next/headers";
import { setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";

import { DashboardContent } from "@/components/dashboard/dashboard-content";
import { resolveCrossAppOrigin, resolveLandingDestination } from "@ksm/shared/lib/roles";
import { readSession } from "@ksm/shared/server/session";

/** Slugs that have a dedicated route tree in this app (HRM). */
const HRM_SLUGS = new Set(["admin", "hr-admin", "hr-director", "employee", "controller", "doctor", "manager"]);

export default async function DashboardPage({ params }: PageProps<"/[locale]/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale);

  const session = await readSession();
  if (!session) redirect("/login");
  const { home, crossApp } = resolveLandingDestination(
    session.user.roles,
    session.user.permissions,
    false,
  );

  // If the user's home slug exists in this app, redirect there.
  const slug = home.split("/")[1];
  if (home !== "/dashboard" && slug && HRM_SLUGS.has(slug)) redirect(home);

  // The user's role belongs to the Payroll app (e.g. PAYROLL_MANAGER, ACCOUNTANT):
  // redirect directly to the Payroll origin instead of rendering 404 relative links here.
  if (crossApp) {
    const hdrs = await headers();
    const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host") ?? "localhost:3002";
    const proto = hdrs.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    const payrollOrigin = resolveCrossAppOrigin(
      true,
      `${proto}://${host}`,
      process.env.NEXT_PUBLIC_PAYROLL_APP_URL,
    );
    redirect(`${payrollOrigin}/${locale}${home}`);
  }

  return <DashboardContent />;
}
