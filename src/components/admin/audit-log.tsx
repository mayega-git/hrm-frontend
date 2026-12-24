"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { PageHeader } from "@ksm/shared/components/shell/page-header";
import { Column, DataTable } from "@ksm/shared/components/ui/data-table";
import { apiFetch, BffApiError } from "@ksm/shared/lib/api-client";
import { formatDateTime } from "@ksm/shared/lib/format";
import type { AdministrationAudit } from "@ksm/shared/server/ksm/modules/admin";

type AuditEntry = AdministrationAudit & { summary: string; actorName: string };

export function AuditLog() {
  const t = useTranslations("admin");
  const tAudit = useTranslations("admin.audit");
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "audit"],
    queryFn: () => apiFetch<AuditEntry[]>("/api/admin/audit?limit=100"),
  });

  const columns: Column<AuditEntry>[] = [
    {
      key: "when",
      header: tAudit("columns.when"),
      cell: (a) => (
        <span className="font-mono-tabular text-[12px] text-ink-2">
          {formatDateTime(a.occurredAt, "fr")}
        </span>
      ),
    },
    {
      key: "what",
      header: tAudit("columns.what"),
      cell: (a) => <span className="text-[13px] font-semibold text-ink">{a.summary}</span>,
    },
    {
      key: "actor",
      header: tAudit("columns.actor"),
      cell: (a) => <span className="break-all text-[12.5px] text-ink-3">{a.actorName}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "KSM HRM" }, { label: "Admin" }, { label: tAudit("title") }]}
        title={tAudit("title")}
        subtitle={tAudit("subtitle")}
      />
      {isLoading ? (
        <div className="grid place-items-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      ) : error || !data ? (
        <div className="rounded-[20px] border border-line bg-white p-10 text-center text-ink-3">
          {error instanceof BffApiError ? error.message : "Failed to load audit"}
        </div>
      ) : (
        <DataTable columns={columns} data={data} rowKey={(a) => a.id} empty="—" />
      )}
    </>
  );
}
