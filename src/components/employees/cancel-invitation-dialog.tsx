"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@ksm/shared/components/ui/button";
import { Dialog } from "@ksm/shared/components/ui/dialog";
import { apiFetch, BffApiError } from "@ksm/shared/lib/api-client";
import type { EmployeeInvitationRequestResponse } from "@ksm/shared/server/ksm/modules/employees";

type CancelInvitationDialogProps = {
  request: EmployeeInvitationRequestResponse | null;
  onClose: () => void;
};

export function CancelInvitationDialog({ request, onClose }: CancelInvitationDialogProps) {
  const t = useTranslations("employees.invitationRequests");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();

  const cancelMutation = useMutation({
    mutationFn: (requestId: string) =>
      apiFetch(`/api/admin/employees/requests/${requestId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success(t("toastCancelled"));
      void queryClient.invalidateQueries({ queryKey: ["hrm", "invitation-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "employees"] });
      onClose();
    },
    onError: (cause) => {
      toast.error(cause instanceof BffApiError ? cause.message : tErrors("unknown"));
    },
  });

  const displayName = request
    ? [request.firstName, request.lastName].filter(Boolean).join(" ") || request.email
    : "";

  return (
    <Dialog
      open={Boolean(request)}
      onClose={() => !cancelMutation.isPending && onClose()}
      title={t("dialog.title")}
      subtitle={t("dialog.subtitle", { name: displayName })}
      size="sm"
      dismissible={!cancelMutation.isPending}
      footer={
        <>
          <Button
            variant="ghost"
            onClick={onClose}
            disabled={cancelMutation.isPending}
          >
            {t("dialog.keep")}
          </Button>
          <Button
            variant="danger"
            onClick={() => request && cancelMutation.mutate(request.id)}
            disabled={cancelMutation.isPending}
          >
            {cancelMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("dialog.confirm")}
          </Button>
        </>
      }
    >
      <p className="text-[13.5px] leading-relaxed text-ink-2">
        {t("dialog.description", { email: request?.email ?? "" })}
      </p>
    </Dialog>
  );
}
