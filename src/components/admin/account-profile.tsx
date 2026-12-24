"use client";

import { useTranslations } from "next-intl";

import { PageHeader } from "@ksm/shared/components/shell/page-header";
import { useSession } from "@ksm/shared/components/providers/session-provider";
import { Card, CardContent } from "@ksm/shared/components/ui/card";
import { roleName } from "@ksm/shared/lib/audit-labels";

/** The signed-in account, for the system administrator who has no employee record. */
export function AccountProfile() {
  const t = useTranslations("admin.profile");
  const { session } = useSession();
  if (!session) return null;
  const roles = Array.from(new Set(session.user.roles.map((role) => roleName(role))));
  const rows = [
    [t("name"), session.user.fullName],
    [t("email"), session.user.email],
    [t("roles"), roles.join(", ")],
    [t("organization"), session.workspace?.organizationName ?? "—"],
  ] as const;

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <Card>
        <CardContent padding="lg">
          <dl className="flex flex-col divide-y divide-line-soft">
            {rows.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                <dt className="text-[13px] text-ink-3">{label}</dt>
                <dd className="break-all text-[13.5px] font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
