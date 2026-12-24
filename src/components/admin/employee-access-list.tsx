"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Info, Loader2, Mail, Plus, Send, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";

import { CancelInvitationDialog } from "@/components/employees/cancel-invitation-dialog";
import { useSession } from "@ksm/shared/components/providers/session-provider";
import { PageHeader } from "@ksm/shared/components/shell/page-header";
import { Badge } from "@ksm/shared/components/ui/badge";
import { Button } from "@ksm/shared/components/ui/button";
import { Card, CardContent } from "@ksm/shared/components/ui/card";
import { Column, DataTable } from "@ksm/shared/components/ui/data-table";
import { Link } from "@ksm/shared/i18n/navigation";
import { createAccountUrl } from "@ksm/shared/env";
import { apiFetch, BffApiError } from "@ksm/shared/lib/api-client";
import type {
  EmployeeInvitationRequestResponse,
  EmployeeResponse,
  OrganizationMembershipResponse,
} from "@ksm/shared/server/ksm/modules/employees";

type AdminEmployeesPayload = {
  requests: EmployeeInvitationRequestResponse[];
  memberships: OrganizationMembershipResponse[];
  employees: EmployeeResponse[];
};

export function EmployeeAccessList() {
  const t = useTranslations("admin.employeeAccess");
  const tInvReq = useTranslations("employees.invitationRequests");
  const tErrors = useTranslations("errors");
  const { session } = useSession();
  const queryClient = useQueryClient();
  const [accountRequiredEmail, setAccountRequiredEmail] = React.useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<EmployeeInvitationRequestResponse | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "employees"],
    queryFn: () => apiFetch<AdminEmployeesPayload>("/api/admin/employees"),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "employees"] });
  };

  const approveMutation = useMutation({
    mutationFn: async (req: EmployeeInvitationRequestResponse) => {
      setAccountRequiredEmail(null);
      return apiFetch(`/api/admin/employees/requests/${req.id}/approve`, {
        method: "POST",
        body: {},
      });
    },
    onSuccess: () => {
      toast.success(t("toasts.approved"));
      invalidate();
    },
    onError: (cause, req) => {
      if (cause instanceof BffApiError) {
        if (cause.errorCode === "EMPLOYEE_ACCOUNT_REQUIRED") {
          setAccountRequiredEmail(req.email);
        }
        toast.error(cause.message);
      } else {
        toast.error(tErrors("unknown"));
      }
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (requestId: string) =>
      apiFetch(`/api/admin/employees/requests/${requestId}/reject`, {
        method: "POST",
        body: { reason: "Refuse par l'administrateur systeme" },
      }),
    onSuccess: () => {
      toast.success(t("toasts.rejected"));
      invalidate();
    },
    onError: (cause) => {
      toast.error(cause instanceof BffApiError ? cause.message : tErrors("unknown"));
    },
  });

  const resendMutation = useMutation({
    mutationFn: (membershipId: string) =>
      apiFetch(`/api/admin/employees/${membershipId}/resend-invitation`, {
        method: "POST",
      }),
    onSuccess: () => {
      toast.success(t("toasts.resent"));
      invalidate();
    },
    onError: (cause) => {
      toast.error(cause instanceof BffApiError ? cause.message : tErrors("unknown"));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (membershipId: string) =>
      apiFetch(`/api/admin/employees/${membershipId}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      toast.success(t("toasts.cancelled"));
      invalidate();
    },
    onError: (cause) => {
      toast.error(cause instanceof BffApiError ? cause.message : tErrors("unknown"));
    },
  });

  const pendingRequests = React.useMemo(
    () => (data?.requests ?? []).filter((r) => r.status === "PENDING_ADMIN_VALIDATION"),
    [data?.requests],
  );

  const employeesByActor = React.useMemo(() => {
    const map = new Map<string, EmployeeResponse>();
    for (const emp of data?.employees ?? []) {
      if (emp.actorId) map.set(emp.actorId, emp);
    }
    return map;
  }, [data?.employees]);

  const requestColumns: Column<EmployeeInvitationRequestResponse>[] = [
    {
      key: "candidate",
      header: t("columns.employee"),
      cell: (r) => (
        <div className="min-w-0">
          <div className="truncate font-semibold text-ink">
            {[r.firstName, r.lastName].filter(Boolean).join(" ") || r.email}
          </div>
          <div className="truncate text-[12px] text-ink-3">{r.email}</div>
        </div>
      ),
    },
    {
      key: "cnps",
      header: "CNPS / Embauche",
      cell: (r) => (
        <div className="text-[12.5px] text-ink-2">
          <div className="font-mono-tabular">{r.cnpsNumber}</div>
          <div className="text-ink-4">{r.hireDate}</div>
        </div>
      ),
    },
    {
      key: "role",
      header: t("columns.role"),
      cell: (r) => <Badge tone="info">{r.requestedRoleCode || "EMPLOYEE"}</Badge>,
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (r) => (
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            onClick={() => approveMutation.mutate(r)}
            disabled={approveMutation.isPending || rejectMutation.isPending}
          >
            <Check className="h-3.5 w-3.5" />
            {t("actions.approveAndInvite")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => rejectMutation.mutate(r.id)}
            disabled={approveMutation.isPending || rejectMutation.isPending}
          >
            <X className="h-3.5 w-3.5" />
            {t("actions.reject")}
          </Button>
          {r.status === "PENDING_ADMIN_VALIDATION" && r.requestedByUserId === session?.user.userId && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCancelTarget(r)}
              disabled={approveMutation.isPending || rejectMutation.isPending}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {tInvReq("cancelButton")}
            </Button>
          )}
        </div>
      ),
    },
  ];

  const membershipColumns: Column<OrganizationMembershipResponse>[] = [
    {
      key: "member",
      header: t("columns.employee"),
      cell: (m) => {
        const emp = m.actorId ? employeesByActor.get(m.actorId) : undefined;
        const name = [m.firstName, m.lastName].filter(Boolean).join(" ") || emp?.actorDisplayName;
        return (
          <div className="min-w-0">
            <div className="truncate font-semibold text-ink">{name || m.email || "—"}</div>
            <div className="truncate text-[12px] text-ink-3">
              {m.email || "—"} {emp?.matricule ? `· ${emp.matricule}` : ""}
            </div>
          </div>
        );
      },
    },
    {
      key: "role",
      header: t("columns.role"),
      cell: (m) => <Badge tone="gray">{m.roleName || "EMPLOYEE"}</Badge>,
    },
    {
      key: "status",
      header: t("columns.login"),
      cell: (m) => {
        if (m.status === "ACTIVE") return <Badge tone="success">{t("statuses.ACTIVE")}</Badge>;
        if (m.status === "PENDING") return <Badge tone="warning">{t("statuses.PENDING")}</Badge>;
        return <Badge tone="gray">{m.status}</Badge>;
      },
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (m) =>
        m.status === "PENDING" ? (
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => resendMutation.mutate(m.id)}
              disabled={resendMutation.isPending || cancelMutation.isPending}
            >
              <Send className="h-3.5 w-3.5" />
              {t("actions.resend")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => cancelMutation.mutate(m.id)}
              disabled={resendMutation.isPending || cancelMutation.isPending}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("actions.cancel")}
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "KSM HRM" }, { label: t("title") }]}
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          session?.user.permissions?.some((p) => p.split("#")[0] === "tenant:admin") && (
            <Link href="/admin/employees/new">
              <Button>
                <Plus className="h-4 w-4" />
                {t("invite")}
              </Button>
            </Link>
          )
        }
      />

      <div className="mb-5 flex items-start gap-2.5 rounded-[14px] border border-line-soft bg-bg-soft/60 px-4 py-3 text-[12.5px] text-ink-2">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
        <p>{t("hint")}</p>
      </div>

      {accountRequiredEmail && (
        <div className="mb-5 flex items-start gap-3 rounded-[14px] border border-warning-300 bg-warning-50 px-5 py-4 text-[13px] text-warning-900">
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-warning-700" />
          <div className="space-y-1">
            <p className="font-semibold">{t("noAccountBanner", { email: accountRequiredEmail })}</p>
            <a
              href={createAccountUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex font-semibold text-teal-700 underline"
            >
              {createAccountUrl}
            </a>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="grid place-items-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        </div>
      ) : error ? (
        <Card>
          <CardContent padding="lg">
            <p className="text-center text-[13px] text-ink-3">
              {error instanceof BffApiError ? error.message : tErrors("unknown")}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-[15px] font-bold text-ink">{t("requestsTitle")}</h2>
            {pendingRequests.length === 0 ? (
              <Card>
                <CardContent padding="lg">
                  <p className="text-center text-[13px] text-ink-3">{t("requestsEmpty")}</p>
                </CardContent>
              </Card>
            ) : (
              <DataTable
                data={pendingRequests}
                columns={requestColumns}
                rowKey={(r) => r.id}
              />
            )}
          </section>

          <section>
            <h2 className="mb-3 text-[15px] font-bold text-ink">{t("membershipsTitle")}</h2>
            {(data?.memberships ?? []).length === 0 ? (
              <Card>
                <CardContent padding="lg">
                  <p className="text-center text-[13px] text-ink-3">{t("empty")}</p>
                </CardContent>
              </Card>
            ) : (
              <DataTable
                data={data?.memberships ?? []}
                columns={membershipColumns}
                rowKey={(m) => m.id}
              />
            )}
          </section>
        </div>
      )}

      <CancelInvitationDialog request={cancelTarget} onClose={() => setCancelTarget(null)} />
    </>
  );
}
