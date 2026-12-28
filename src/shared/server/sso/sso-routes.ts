import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { serverEnv } from "@ksm/shared/env";
import { logAuthEvent } from "@ksm/shared/server/auth-flow";
import { callKsm } from "@ksm/shared/server/ksm/client";
import type { LoginResponse } from "@ksm/shared/server/ksm/modules/auth";
import { completeLogin } from "@ksm/shared/server/login-completion";

import {
  handleCallback,
  logoutUrl,
  SsoError,
  startLogin,
  type PendingLogin,
  type YowAuthSsoConfig,
} from "./yowauth-sso";

/**
 * Connexion par le portail Yowyob (code d'autorisation + PKCE), contrat login/SSO-CONTRAT.md.
 * C'est la seule connexion : sans YOWAUTH_URL et YOWAUTH_REDIRECT_URI, personne ne peut entrer.
 */

export function ssoConfig(): YowAuthSsoConfig | null {
  if (!serverEnv?.YOWAUTH_URL || !serverEnv.YOWAUTH_REDIRECT_URI) return null;
  return {
    portalUrl: serverEnv.YOWAUTH_URL,
    kernelUrl: serverEnv.KSM_BASE_URL,
    clientId: serverEnv.KSM_CLIENT_ID,
    clientSecret: serverEnv.KSM_API_KEY,
    redirectUri: serverEnv.YOWAUTH_REDIRECT_URI,
  };
}

/** Adresse de déconnexion du portail, ou null si le SSO n'est pas configuré. */
export function ssoLogoutUrl(): string | null {
  const config = ssoConfig();
  return config ? logoutUrl(config, new URL("/", config.redirectUri).toString()) : null;
}

// Les cookies de localhost sont partagés entre ports : un nom par application.
const pendingCookie = () => `${serverEnv?.SESSION_COOKIE_NAME ?? "app"}_sso`;
const PENDING_PATH = "/auth/callback";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (value: string | null) => (value && UUID.test(value) ? value : undefined);

// L'adresse publique vient de la configuration : derrière le proxy, request.url est l'adresse interne.
const appUrl = (config: YowAuthSsoConfig, path: string) => new URL(path, config.redirectUri);

export function ssoStartRoute(request: NextRequest): NextResponse {
  const config = ssoConfig();
  // Redirection relative : derrière le proxy, request.url porte l'adresse interne.
  if (!config) return new NextResponse(null, { status: 302, headers: { Location: "/login?reason=unavailable" } });

  const query = request.nextUrl.searchParams;
  const asked = query.get("prompt");
  const prompt = asked === "create" || asked === "login" || asked === "select_account" ? asked : undefined;
  const { url, pending } = startLogin(config, {
    prompt,
    organizationId: uuid(query.get("organization_id")),
    agencyId: uuid(query.get("agency_id")),
  });

  const response = NextResponse.redirect(url);
  response.cookies.set(pendingCookie(), JSON.stringify(pending), {
    httpOnly: true,
    sameSite: "lax",
    secure: serverEnv?.NODE_ENV === "production",
    path: PENDING_PATH,
    maxAge: 600,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function readPending(value: string | undefined): PendingLogin | null {
  try {
    const parsed = JSON.parse(value ?? "") as Partial<PendingLogin>;
    return parsed.state && parsed.verifier ? { state: parsed.state, verifier: parsed.verifier } : null;
  } catch {
    return null;
  }
}

/**
 * Droits portés par le jeton : ce sont ceux qu'une connexion par formulaire rend dans `authorities`.
 * Le jeton vient du Noyau par un échange de serveur à serveur, sa signature n'est pas revérifiée ici.
 */
function tokenPermissions(accessToken: string): string[] {
  const claims = JSON.parse(Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString("utf8"));
  if (!Array.isArray(claims.permissions)) throw new Error("jeton sans liste de droits");
  return claims.permissions;
}

export async function ssoCallbackRoute(request: NextRequest): Promise<NextResponse> {
  const config = ssoConfig();
  if (!config) return new NextResponse(null, { status: 302, headers: { Location: "/login?reason=unavailable" } });

  const finish = (path: string) => {
    const response = NextResponse.redirect(appUrl(config, path));
    response.cookies.set(pendingCookie(), "", { path: PENDING_PATH, maxAge: 0 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  };

  // TEMPORAIRE (SSO-DEBUG) : résumé du retour du portail, rendu dans la console du navigateur par un cookie
  // lisible côté client (shared/components/auth/sso-debug.tsx). Aucun jeton n'y figure. À retirer après diagnostic.
  const debug: Record<string, unknown> = { step: "start" };
  const withDebug = (response: NextResponse) => {
    response.cookies.set(DEBUG_COOKIE, debugValue(debug), { path: "/", maxAge: 300, httpOnly: false, sameSite: "lax" });
    return response;
  };

  try {
    const pending = readPending(request.cookies.get(pendingCookie())?.value);
    debug.pendingCookie = Boolean(pending);
    debug.step = "token-exchange";
    const tokens = await handleCallback(config, request.nextUrl.searchParams, pending);
    debug.tokens = {
      tenantId: tokens.tenantId,
      organizationId: tokens.organizationId,
      agencyId: tokens.agencyId ?? null,
      hasRefresh: Boolean(tokens.refreshToken),
      claims: describeClaims(tokens.accessToken),
    };

    // Guide /docs/sso, étapes 7 et 8 : le profil se lit sur /api/users/me, puis la session s'ouvre
    // avec les jetons reçus, comme après une connexion classique.
    debug.step = "users-me";
    const profile = await callKsm<LoginResponse>("/api/users/me", {
      headers: { Authorization: `Bearer ${tokens.accessToken}`, "X-Tenant-Id": tokens.tenantId },
    });
    debug.profile = {
      id: profile?.id ?? null,
      tenantId: profile?.tenantId ?? null,
      organizations: (profile?.organizations ?? []).map((o) => ({
        organizationId: o.organizationId,
        tenantId: o.tenantId,
        name: o.organizationName,
        roleCodes: o.roleCodes,
      })),
      chosenOrganizationInProfile: (profile?.organizations ?? []).some((o) => o.organizationId === tokens.organizationId),
      organizationsInChosenTenant: (profile?.organizations ?? []).filter((o) => o.tenantId === tokens.tenantId).length,
    };
    if (!profile?.id) throw new Error("/api/users/me: profil absent");

    // L'organisation choisie sur le portail passe en tête : son nom est celui que l'écran affiche.
    const organizations = [...(profile.organizations ?? [])].sort(
      (a, b) => Number(b.organizationId === tokens.organizationId) - Number(a.organizationId === tokens.organizationId),
    );
    debug.step = "token-permissions";
    const authorities = tokenPermissions(tokens.accessToken);
    debug.step = "complete-login";
    await completeLogin(
      {
        selectedTenantId: tokens.tenantId,
        selectedOrganizationId: tokens.organizationId,
        session: {
          ...profile,
          organizations,
          accessToken: tokens.accessToken,
          authorities,
          expiresInSeconds: tokens.expiresIn,
        },
      },
      { refreshToken: tokens.refreshToken ?? undefined, agencyId: tokens.agencyId ?? undefined },
    );
    debug.step = "done";
    return withDebug(finish("/dashboard"));
  } catch (error) {
    debug.error = {
      name: error instanceof Error ? error.name : typeof error,
      message: error instanceof Error ? error.message : String(error),
      code: error instanceof SsoError ? error.code : undefined,
      status: error instanceof SsoError ? error.status : undefined,
    };
    logAuthEvent("sso_callback_failed", { step: debug.step, cause: error instanceof Error ? error.message : String(error) });
    return withDebug(finish("/login?reason=sso"));
  }
}

const DEBUG_COOKIE = "sso_debug";
const DEBUG_MAX_JSON = 3000;

/** TEMPORAIRE (SSO-DEBUG) : le résumé en base64url, allégé par étapes pour tenir dans un cookie. */
function debugValue(debug: Record<string, unknown>): string {
  type Light = {
    tokens?: { claims?: { permissionsSample?: unknown } };
    profile?: { organizations?: Array<{ roleCodes?: unknown }> };
  };
  const light = JSON.parse(JSON.stringify(debug)) as Light;
  const steps: Array<() => void> = [
    () => delete light.tokens?.claims?.permissionsSample,
    () => light.profile?.organizations?.forEach((org) => delete org.roleCodes),
  ];
  let json = JSON.stringify(light);
  for (const step of steps) {
    if (json.length <= DEBUG_MAX_JSON) break;
    step();
    json = JSON.stringify(light);
  }
  return Buffer.from(json.slice(0, DEBUG_MAX_JSON), "utf8").toString("base64url");
}

/** TEMPORAIRE (SSO-DEBUG) : forme du jeton, sans sa valeur. */
function describeClaims(accessToken: string): Record<string, unknown> {
  try {
    const claims = JSON.parse(Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString("utf8"));
    const permissions: unknown = claims.permissions;
    const ids = Object.fromEntries(
      Object.entries(claims).filter(([key, value]) => /tenant|org|agency|scope/i.test(key) && typeof value !== "object"),
    );
    return {
      keys: Object.keys(claims),
      ids,
      permissionsType: Array.isArray(permissions) ? "array" : typeof permissions,
      permissionsCount: Array.isArray(permissions) ? permissions.length : null,
      permissionsSample: Array.isArray(permissions) ? permissions.slice(0, 12) : null,
    };
  } catch (error) {
    return { unreadable: error instanceof Error ? error.message : String(error) };
  }
}
