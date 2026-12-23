import { NextRequest } from "next/server";
import { serverEnv } from "@ksm/shared/env";

export async function POST(request: NextRequest) {
  let body: { token?: string } = {};
  try {
    body = (await request.json()) as { token?: string };
  } catch {
    return Response.json(
      { ok: false, error: { code: "INVALID_BODY", message: "Corps de requete invalide." } },
      { status: 400 },
    );
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!token) {
    return Response.json(
      { ok: false, error: { code: "TOKEN_REQUIRED", message: "Jeton d'invitation manquant." } },
      { status: 400 },
    );
  }

  try {
    if (!serverEnv) {
      return Response.json(
        { ok: false, error: { code: "CONFIG_ERROR", message: "Configuration serveur absente." } },
        { status: 500 },
      );
    }
    const res = await fetch(`${serverEnv.KSM_BASE_URL}/api/employees/invitations/accept`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Client-Id": serverEnv.KSM_CLIENT_ID,
        "X-Api-Key": serverEnv.KSM_API_KEY,
      },
      body: JSON.stringify({ token }),
      cache: "no-store",
    });

    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      const code =
        (payload && typeof payload === "object" && "errorCode" in payload && typeof payload.errorCode === "string"
          ? payload.errorCode
          : null) ??
        (payload && typeof payload === "object" && "code" in payload && typeof payload.code === "string"
          ? payload.code
          : null) ??
        "INVITATION_ACCEPT_FAILED";
      const message =
        (payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
          ? payload.message
          : null) ?? `Echec d'acceptation (${res.status}).`;
      return Response.json({ ok: false, error: { code, message } }, { status: res.status });
    }

    const data =
      payload && typeof payload === "object" && "data" in payload ? payload.data : payload;
    return Response.json({ ok: true, data }, { status: 200 });
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: {
          code: "KSM_UNREACHABLE",
          message: err instanceof Error ? err.message : "Service KSM injoignable.",
        },
      },
      { status: 502 },
    );
  }
}
