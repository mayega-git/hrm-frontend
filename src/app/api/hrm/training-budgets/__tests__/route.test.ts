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
  callKsm: vi.fn(),
}));

vi.mock("@ksm/shared/server/session", () => ({
  readSession: mocks.readSession,
}));

vi.mock("@ksm/shared/server/ksm/client", () => ({
  callKsm: mocks.callKsm,
}));

import { GET as getBudgets } from "../route";
import { GET as getTrainingRequests } from "../../trainings/requests/route";

describe("P1 organizationId resolution without HTTP 500", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("falls back to #ORGANIZATION permission scope when session.workspace lacks organizationId", async () => {
    const orgId = "00000000-0000-0000-0000-0000000a0002";
    const session = {
      user: {
        userId: "u-1",
        permissions: [
          `hrm:budget:read#ORGANIZATION:${orgId}`,
          `hrm:training:manage#ORGANIZATION:${orgId}`,
        ],
      },
      workspace: { tenantId: "t-1", organizationId: "" },
    };
    mocks.readSession.mockResolvedValue(session);
    mocks.callKsm.mockResolvedValue([]);

    const budgetRes = await getBudgets(
      new NextRequest("http://localhost:3002/api/hrm/training-budgets?annee=2026"),
    );
    expect(budgetRes.status).toBe(200);
    expect(mocks.callKsm).toHaveBeenCalledWith(
      `/api/v1/hrm/training-budgets?organizationId=${orgId}&annee=2026`,
      {},
      { session },
    );

    const reqRes = await getTrainingRequests(
      new NextRequest("http://localhost:3002/api/hrm/trainings/requests?status=PENDING"),
    );
    expect(reqRes.status).toBe(200);
    expect(mocks.callKsm).toHaveBeenCalledWith(
      `/api/v1/hrm/trainings/requests?organizationId=${orgId}&status=PENDING`,
      {},
      { session },
    );
  });

  it("returns 400 ORGANIZATION_REQUIRED instead of 500 when no organization exists anywhere", async () => {
    mocks.readSession.mockResolvedValue({
      user: {
        userId: "u-1",
        permissions: ["hrm:budget:read", "hrm:training:manage"],
      },
    });

    const budgetRes = await getBudgets(
      new NextRequest("http://localhost:3002/api/hrm/training-budgets?annee=2026"),
    );
    expect(budgetRes.status).toBe(400);
    const budgetJson = await budgetRes.json();
    expect(budgetJson.errorCode).toBe("ORGANIZATION_REQUIRED");

    const reqRes = await getTrainingRequests(
      new NextRequest("http://localhost:3002/api/hrm/trainings/requests?status=PENDING"),
    );
    expect(reqRes.status).toBe(400);
    const reqJson = await reqRes.json();
    expect(reqJson.errorCode).toBe("ORGANIZATION_REQUIRED");
    expect(mocks.callKsm).not.toHaveBeenCalled();
  });
});
