import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));
vi.mock("@ksm/shared/env", () => ({
  serverEnv: {
    KSM_BASE_URL: "http://ksm.test",
    KSM_CLIENT_ID: "client-1",
    KSM_API_KEY: "secret-1",
    LOG_LEVEL: "silent",
    NODE_ENV: "test",
  },
}));

const mocks = vi.hoisted(() => ({
  readSession: vi.fn(),
  getEmployeeInvitationRequest: vi.fn(),
  cancelInvitationRequest: vi.fn(),
}));

vi.mock("@ksm/shared/server/session", () => ({
  readSession: mocks.readSession,
}));

vi.mock("@ksm/shared/server/ksm/modules/employees", () => ({
  getEmployeeInvitationRequest: mocks.getEmployeeInvitationRequest,
  cancelInvitationRequest: mocks.cancelInvitationRequest,
}));

import { DELETE } from "../route";

describe("DELETE /api/admin/employees/requests/[requestId]", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mocks.readSession.mockResolvedValueOnce(null);
    const res = await DELETE(new NextRequest("http://localhost:3002/api/admin/employees/requests/req-1"), {
      params: Promise.resolve({ requestId: "req-1" }),
    });
    expect(res.status).toBe(401);
  });

  it("returns 403 when user lacks create/admin permission", async () => {
    mocks.readSession.mockResolvedValueOnce({
      user: { userId: "user-emp", roles: ["EMPLOYEE"], permissions: ["hrm:employee:read"] },
    });
    const res = await DELETE(new NextRequest("http://localhost:3002/api/admin/employees/requests/req-1"), {
      params: Promise.resolve({ requestId: "req-1" }),
    });
    expect(res.status).toBe(403);
    expect(mocks.cancelInvitationRequest).not.toHaveBeenCalled();
  });

  it("returns 403 when requester does not own request and is not tenant:admin", async () => {
    mocks.readSession.mockResolvedValueOnce({
      user: { userId: "other-hr", roles: ["HR_ADMIN"], permissions: ["hrm:employee:create"] },
    });
    mocks.getEmployeeInvitationRequest.mockResolvedValueOnce({
      id: "req-1",
      requestedByUserId: "hr-owner",
      status: "PENDING_ADMIN_VALIDATION",
    });
    const res = await DELETE(new NextRequest("http://localhost:3002/api/admin/employees/requests/req-1"), {
      params: Promise.resolve({ requestId: "req-1" }),
    });
    expect(res.status).toBe(403);
    expect(mocks.cancelInvitationRequest).not.toHaveBeenCalled();
  });

  it("cancels the request cleanly when requested by its author", async () => {
    const session = {
      user: { userId: "hr-owner", roles: ["HR_ADMIN"], permissions: ["hrm:employee:create"] },
    };
    mocks.readSession.mockResolvedValueOnce(session);
    mocks.getEmployeeInvitationRequest.mockResolvedValueOnce({
      id: "req-1",
      requestedByUserId: "hr-owner",
      status: "PENDING_ADMIN_VALIDATION",
    });
    mocks.cancelInvitationRequest.mockResolvedValueOnce({
      id: "req-1",
      status: "CANCELLED",
    });
    const res = await DELETE(new NextRequest("http://localhost:3002/api/admin/employees/requests/req-1"), {
      params: Promise.resolve({ requestId: "req-1" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.status).toBe("CANCELLED");
    expect(mocks.cancelInvitationRequest).toHaveBeenCalledWith("req-1", session);
  });
});
