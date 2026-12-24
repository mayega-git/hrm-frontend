"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Props = {
  token: string;
  createAccountUrl: string;
};

type AcceptState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; organizationId?: string; email?: string }
  | { status: "error"; code?: string; message: string };

export function InvitationAcceptView({ token, createAccountUrl }: Props) {
  const [state, setState] = useState<AcceptState>(
    token ? { status: "loading" } : { status: "error", message: "Aucun jeton d'invitation fourni dans l'URL." },
  );

  useEffect(() => {
    if (!token) {
      return;
    }
    let cancelled = false;

    async function run() {
      try {
        const res = await fetch("/api/org/invitations/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const json = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !json?.ok) {
          setState({
            status: "error",
            code: json?.error?.code,
            message: json?.error?.message ?? "Impossible d'accepter cette invitation.",
          });
          return;
        }
        setState({
          status: "success",
          organizationId: json?.data?.organizationId,
          email: json?.data?.email,
        });
      } catch {
        if (!cancelled) {
          setState({
            status: "error",
            message: "Erreur reseau lors de l'acceptation de l'invitation.",
          });
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          KSM HRM &middot; Invitation organisation
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          {state.status === "loading" && "Validation de votre invitation..."}
          {state.status === "success" && "Invitation acceptee"}
          {state.status === "error" && "Invitation non valide"}
          {state.status === "idle" && "Acceptation d'invitation"}
        </h1>

        {state.status === "loading" && (
          <p className="mt-3 text-sm text-slate-600">
            Veuillez patienter pendant l&apos;activation de votre rattachement a l&apos;organisation.
          </p>
        )}

        {state.status === "success" && (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-slate-700">
              Votre acces membre{state.email ? ` (${state.email})` : ""} est desormais actif.
              Connectez-vous avec votre compte yowauth pour acceder a votre espace employe HRM.
            </p>
            <Link
              href="/fr/login"
              className="inline-flex w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Se connecter a HRM
            </Link>
          </div>
        )}

        {state.status === "error" && (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p className="font-medium">{state.message}</p>
              {state.code && <p className="mt-1 text-xs text-red-600">Code : {state.code}</p>}
            </div>
            <p className="text-sm text-slate-600">
              Si vous n&apos;avez pas encore de compte yowauth, creez-le d&apos;abord puis demandez a votre
              administrateur ou responsable des Ressources Humaines de renvoyer l&apos;invitation.
            </p>
            <div className="flex flex-col gap-2">
              <a
                href={createAccountUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Creer mon compte sur yowauth
              </a>
              <Link
                href="/fr/login"
                className="inline-flex w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Aller a la page de connexion
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
