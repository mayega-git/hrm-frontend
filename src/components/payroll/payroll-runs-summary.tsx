"use client";

import { useEffect, useState } from "react";

type PayrollRunSummary = {
  id: string;
  periode: string;
  runType: string;
  status: string;
  currency: string;
  totalGross: number | string;
  totalEmployeeDeductions: number | string;
  totalIncomeTax: number | string;
  totalNet: number | string;
  totalEmployerCharges: number | string;
  nbEmployes: number;
  calculatedAt: string | null;
  validatedAt: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  closedAt: string | null;
};

const STATUS_BADGE: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  CALCULATED: "bg-blue-50 text-blue-700",
  VALIDATED: "bg-indigo-50 text-indigo-700",
  APPROVED: "bg-emerald-50 text-emerald-700",
  PAYMENT_INITIATED: "bg-amber-50 text-amber-800",
  PAID: "bg-teal-50 text-teal-800",
  CLOSED: "bg-slate-200 text-slate-800",
  REJECTED: "bg-red-50 text-red-700",
};

function formatMoney(value: number | string | null | undefined, currency: string) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return `0 ${currency}`;
  return `${new Intl.NumberFormat("fr-FR").format(Math.round(num))} ${currency}`;
}

export function PayrollRunsSummary() {
  const [runs, setRuns] = useState<PayrollRunSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/hrm/payroll/runs", { cache: "no-store" });
        const json = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !json?.ok) {
          setError(json?.message ?? "Impossible de charger les syntheses de paie.");
          return;
        }
        setRuns(Array.isArray(json.data) ? json.data : []);
      } catch {
        if (!cancelled) setError("Erreur reseau lors du chargement de la synthese de paie.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Direction des ressources humaines &middot; Consultation paie
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              Synthese des cycles de paie
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Suivi en lecture seule des lots de paie et masses salariales de l&apos;organisation.
              L&apos;execution, la validation et le paiement s&apos;effectuent dans l&apos;espace Responsable paie.
            </p>
          </div>
        </div>
      </div>

      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Chargement des cycles de paie...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          {error}
        </div>
      )}

      {!loading && !error && runs.length === 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Aucun cycle de paie enregistre pour cette organisation.
        </div>
      )}

      {!loading && !error && runs.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3 text-right">Effectif</th>
                  <th className="px-4 py-3 text-right">Brut total</th>
                  <th className="px-4 py-3 text-right">Net a payer</th>
                  <th className="px-4 py-3 text-right">Charges patronales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {runs.map((run) => (
                  <tr key={run.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {run.periode}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{run.runType}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_BADGE[run.status] ?? "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {run.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                      {run.nbEmployes}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-800">
                      {formatMoney(run.totalGross, run.currency || "XAF")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-teal-800">
                      {formatMoney(run.totalNet, run.currency || "XAF")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                      {formatMoney(run.totalEmployerCharges, run.currency || "XAF")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
