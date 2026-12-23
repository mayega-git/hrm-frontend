import "server-only";

import { callKsm } from "@ksm/shared/server/ksm/client";
import type { AppSession } from "@ksm/shared/lib/types/auth";

export type AdminResetPasswordResult = {
  userId: string;
  username: string;
  email: string;
  temporaryPassword: string;
};

/**
 * Administrative credential reset (auth-core): regenerate an existing admin account's password.
 */
export function adminResetUserPassword(userId: string, session: AppSession) {
  return callKsm<AdminResetPasswordResult>(
    `/api/auth/users/${userId}/reset-password`,
    { method: "POST", body: {} },
    { session },
  );
}
