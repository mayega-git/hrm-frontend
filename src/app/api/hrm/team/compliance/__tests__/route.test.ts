import { afterEach, describe, expect, it, vi } from "vitest";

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
  findMyEmployee: vi.fn(),
  listEmployees: vi.fn(),
  listContracts: vi.fn(),
  listFitness: vi.fn(),
}));

vi.mock("@ksm/shared/server/session", () => ({
  readSession: mocks.readSession,
}));

vi.mock("@ksm/shared/server/orchestration/find-my-employee", () => ({
  findMyEmployee: mocks.findMyEmployee,
}));

vi.mock("@ksm/shared/server/ksm/modules/employees", () => ({
  listEmployees: mocks.listEmployees,
  listContracts: mocks.listContracts,
}));

vi.mock("@ksm/shared/server/ksm/modules/medical", () => ({
  listFitness: mocks.listFitness,
}));

import { GET } from "../route";

describe("GET /api/hrm/team/compliance", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with contract alerts and skips medical fitness when user lacks hrm:medical:fitness", async () => {
    mocks.readSession.mockResolvedValueOnce({
      user: {
        userId: "mgr-user",
        roles: ["MANAGER#ORGANIZATION:org-1"],
        permissions: ["hrm:contract:read#ORGANIZATION:org-1", "hrm:employee:read#ORGANIZATION:org-1"],
      },
    });
    mocks.findMyEmployee.mockResolvedValueOnce({ id: "emp-mgr" });
    mocks.listEmployees.mockResolvedValueOnce([
      { id: "emp-sub", managerId: "emp-mgr", actorDisplayName: "Pauline Employe" },
    ]);
    const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    mocks.listContracts.mockResolvedValueOnce([
      { id: "ctr-1", type: "CDD", status: "ACTIVE", dateFin: soon },
    ]);

    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.contractAlerts).toHaveLength(1);
    expect(json.data.medicalAlerts).toEqual([]);
    expect(mocks.listFitness).not.toHaveBeenCalled();
  });
});
