"use client";

import { useEffect } from "react";

const COOKIE = "sso_debug";

/**
 * TEMPORAIRE (SSO-DEBUG) : écrit dans la console du navigateur le résumé que le retour du portail dépose dans le
 * cookie `sso_debug` (étape atteinte, erreur, forme du jeton, organisations du profil). Aucun jeton n'y figure.
 * À retirer avec le cookie une fois le diagnostic terminé.
 */
export function SsoDebug() {
  useEffect(() => {
    const raw = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${COOKIE}=`))
      ?.slice(COOKIE.length + 1);
    if (!raw) return;
    try {
      const bytes = Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
      const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
      console.log("[SSO-DEBUG]", data);
      console.log("[SSO-DEBUG] json\n" + JSON.stringify(data, null, 2));
    } catch (error) {
      console.warn("[SSO-DEBUG] résumé illisible (cookie tronqué ?)", error);
    }
  }, []);

  return null;
}
