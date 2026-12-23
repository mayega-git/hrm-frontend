import "server-only";

import type { NextRequest } from "next/server";

import { fail } from "@ksm/shared/server/api-response";
import { assertNoRoleCumulation } from "@ksm/shared/server/admin/exclusive-roles";
import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import * as adminApi from "@ksm/shared/server/ksm/modules/admin";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const { userId } = await params;
  return requirePermissionRoute(
    ["administration:roles:read", "administration:roles:write"],
    async (session) => {
      const data = await adminApi.listUserRoles(userId, session);
      return Response.json({ ok: true, data });
    },
  );
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const { userId } = await params;
  return requirePermissionRoute("administration:roles:write", async (session) => {
    const body = (await request.json()) as {
      roleId: string;
      scope: string;
      scopeType?: string;
      scopeId?: string | null;
    };
    const roles = await adminApi.listRoles(session);
    const targetRole = roles.find((r) => r.id === body.roleId);
    if (!targetRole) {
      return fail(404, "NOT_FOUND", "Unknown role");
    }
    const cumulationConflict = await assertNoRoleCumulation({
      userId,
      targetRole,
      session,
      roles,
    });
    if (cumulationConflict) {
      return cumulationConflict;
    }
    const data = await adminApi.assignRole(userId, body, session);
    return Response.json({ ok: true, data }, { status: 201 });
  });
}
