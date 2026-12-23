"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Info,
  KeyRound,
  Loader2,
  Plus,
  ShieldCheck,
  Stethoscope,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import { PageHeader } from "@ksm/shared/components/shell/page-header";
import { Avatar } from "@ksm/shared/components/ui/avatar";
import { Badge } from "@ksm/shared/components/ui/badge";
import { Button } from "@ksm/shared/components/ui/button";
import { Column, DataTable } from "@ksm/shared/components/ui/data-table";
import { Link } from "@ksm/shared/i18n/navigation";
import { apiFetch, BffApiError } from "@ksm/shared/lib/api-client";
import { formatDate } from "@ksm/shared/lib/format";
import type { ManagementAccount } from "@/app/api/admin/management-accounts/route";

const FUNCTION_TONE: Record<string, "violet" | "success" | "info" | "gray"> = {
  HR_ADMIN: "violet",
  PAYROLL_MANAGER: "success",
  OCCUPATIONAL_DOCTOR: "info",
};

const FUNCTION_ICON: Record<string, typeof ShieldCheck> = {
  HR_ADMIN: ShieldCheck,
  PAYROLL_MANAGER: Wallet,
  OCCUPATIONAL_DOCTOR: Stethoscope,
};

export function ManagementAccountsList() {
  const t = useTranslations("admin");
  const tAcc = useTranslations("admin.managementAccounts");
  const tCommon = useTranslations("common");

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "management-accounts"],
    queryFn: () => apiFetch<ManagementAccount[]>("/api/admin/management-accounts"),
  });

  const columns: Column<ManagementAccount>[] = [
    {
      key: "name",
      header: tAcc("columns.account"),
      cell: (a) => (
        <div className="flex items-center gap-3">
          <Avatar name={a.username} size="md" />
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink">{a.username}</div>
            <div className="truncate text-[12px] text-ink-3">{a.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: "function",
      header: tAcc("columns.function"),
      cell: (a) => (
        <div className="flex flex-wrap gap-1.5">
          {a.functions.map((fn) => {
            const Icon = FUNCTION_ICON[fn.code] ?? ShieldCheck;
            return (
              <Badge key={fn.roleId} tone={FUNCTION_TONE[fn.code] ?? "gray"}>
                <Icon className="h-3 w-3" />
                {fn.name}
              </Badge>
            );
          })}
        </div>
      ),
    },
    {
      key: "status",
      header: tAcc("columns.status"),
      cell: (a) =>
        a.forcePasswordChange ? (
          <Badge tone="warning">
            <KeyRound className="h-3 w-3" />
            {tAcc("status.pendingPassword")}
          </Badge>
        ) : a.status === "ACTIVE" ? (
          <Badge tone="success">{tCommon("status.active")}</Badge>
        ) : (
          <Badge tone="gray">{a.status}</Badge>
        ),
    },
    {
      key: "createdAt",
      header: tAcc("columns.createdAt"),
      cell: (a) => formatDate(a.createdAt, { locale: "fr" }),
    },
  ];

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "KSM HRM" }, { label: t("landing.title") }, { label: tAcc("title") }]}
        title={tAcc("title")}
        subtitle={tAcc("subtitle")}
        actions={
          <Link href="/admin/role-assignments">
            <Button>
              <Plus className="h-4 w-4" />
              {tAcc("new")}
            </Button>
          </Link>
        }
      />

      <div className="mb-5 flex items-start gap-2.5 rounded-[14px] border border-line-soft bg-bg-soft/60 px-4 py-3 text-[12.5px] text-ink-2">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
        <p>{tAcc("employeeHint")}</p>
      </div>

      {isLoading ? (
        <div className="grid place-items-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      ) : error ? (
        <div className="rounded-[20px] border border-line bg-white p-10 text-center text-ink-3">
          {error instanceof BffApiError ? error.message : tAcc("loadError")}
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={data ?? []}
          rowKey={(a) => a.id}
          empty={tAcc("empty")}
        />
      )}
    </>
  );
}
