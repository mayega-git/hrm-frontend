import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@ksm/shared/env", () => ({
  serverEnv: {
    KSM_BASE_URL: "http://ksm.test",
    KSM_CLIENT_ID: "client-1",
    KSM_API_KEY: "secret-1",
  },
}));

import { POST } from "../route";

describe("POST /api/org/invitations/accept", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects missing token with 400", async () => {
    const req = new NextRequest("http://localhost:3002/api/org/invitations/accept", {
      method: "POST",
      body: JSON.stringify({ token: "   " }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("TOKEN_REQUIRED");
  });

  it("forwards token to KSM without tenant/org headers and returns 200 on success", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { id: "m-1", organizationId: "org-1", status: "ACTIVE" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const req = new NextRequest("http://localhost:3002/api/org/invitations/accept", {
      method: "POST",
      body: JSON.stringify({ token: "tok-123" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.status).toBe("ACTIVE");

    const [, init] = fetchMock.mock.calls[0];
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers["X-Tenant-Id"]).toBeUndefined();
    expect(headers["X-Organization-Id"]).toBeUndefined();
    expect(headers["X-Client-Id"]).toBe("client-1");
  });

  it("propagates KSM error status (expired/used/409)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ errorCode: "INVITATION_EXPIRED", message: "Expired" }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const req = new NextRequest("http://localhost:3002/api/org/invitations/accept", {
      method: "POST",
      body: JSON.stringify({ token: "expired-tok" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("INVITATION_EXPIRED");
  });
});
