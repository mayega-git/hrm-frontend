import "server-only";

import type { NextRequest } from "next/server";

import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import { describeAuditEntry, roleName } from "@ksm/shared/lib/audit-labels";
import * as adminApi from "@ksm/shared/server/ksm/modules/admin";

export async function GET(request: NextRequest) {
  const limit = Number(request.nextUrl.searchParams.get("limit") ?? "50");
  return requirePermissionRoute("administration:audit:read", async (session) => {
    const [entries, users, roles] = await Promise.all([
      adminApi.listAudit(session, Math.min(200, Math.max(1, limit))),
      adminApi.listTenantUsers(session).catch(() => []),
      adminApi.listRoles(session).catch(() => []),
    ]);
    const names = {
      users: new Map(users.map((user) => [user.id, user.email || user.username])),
      roles: new Map(roles.map((role) => [role.id, roleName(role.code, role.name)])),
    };
    const data = entries.map((entry) => ({ ...entry, ...describeAuditEntry(entry, names) }));
    return Response.json({ ok: true, data });
  });
}
