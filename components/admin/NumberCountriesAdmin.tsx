import React, { useCallback, useEffect, useState } from "react";
import { adminApi } from "../../services/adminApi";
import { useErrorModal } from "../../lib/errorModal";

/**
 * Super Admin → Phone countries.
 *
 * Which countries customers can buy numbers in and place outbound calls to.
 * Off: the country disappears from the buy screen, purchases and outbound
 * calls to it are refused (campaigns included). Inbound calls always work.
 * On: also switches on outbound calling to it at the phone carrier.
 * See agently-server/lib/number-countries.js.
 */

type Country = Awaited<ReturnType<typeof adminApi.numberCountries>>["countries"][number];
type Verification = Awaited<ReturnType<typeof adminApi.businessVerifications>>["verifications"][number];

const card =
  "rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

const STATUS_TONE: Record<string, string> = {
  approved: "bg-emerald-50 text-emerald-700",
  rejected: "bg-rose-50 text-rose-700",
  needs_changes: "bg-amber-50 text-amber-700",
  submitted: "bg-sky-50 text-sky-700",
  in_review: "bg-sky-50 text-sky-700",
  draft: "bg-slate-100 text-slate-600",
};

const NumberCountriesAdmin: React.FC = () => {
  const [countries, setCountries] = useState<Country[]>([]);
  const [migrationApplied, setMigrationApplied] = useState(true);
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  useErrorModal(error, () => setError(""));
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [countryResult, verificationResult] = await Promise.all([
        adminApi.numberCountries(),
        adminApi.businessVerifications().catch(() => ({ verifications: [] })),
      ]);
      setCountries(countryResult.countries || []);
      setMigrationApplied(countryResult.migrationApplied !== false);
      setVerifications(verificationResult.verifications || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load countries.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (country: Country) => {
    setBusy(country.iso);
    setNotice("");
    try {
      const result = await adminApi.setNumberCountry(country.iso, !country.enabled);
      if (result.carrierWarning) setError(result.carrierWarning);
      setNotice(
        `${country.name} is now ${result.enabled ? "ON" : "OFF"} for every customer.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the switch.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className={card}>
        <h2 className="text-lg font-semibold text-slate-900">Phone countries</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
          Choose where customers can get phone numbers and place calls. A country
          that's off disappears from the buy screen, and purchases and outbound
          calls to it (campaigns included) are refused. Inbound calls from
          anywhere always work. Turning a country on also enables outbound calling
          to it with the phone carrier.
        </p>
        {!migrationApplied && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            The database update for country switches isn't applied yet, so only the
            United States and Canada are available and switches can't be saved.
          </p>
        )}
      </div>

      {notice && (
        <div
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          role="status"
        >
          {notice}
        </div>
      )}

      <div className={`${card} divide-y divide-slate-100 p-0`}>
        {loading ? (
          <p className="p-5 text-sm text-slate-500">Loading…</p>
        ) : (
          countries.map((country) => (
            <div
              key={country.iso}
              className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {country.name} <span className="text-slate-400">({country.iso})</span>
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${country.enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                  >
                    {country.enabled ? "On" : "Off"}
                  </span>
                  {country.verificationRequired && (
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-700">
                      Needs business verification
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {country.verificationRequired
                    ? "Customers upload their business documents in Agently and can buy once approved."
                    : "No paperwork needed — customers can buy right away."}
                  {country.updatedBy ? ` Last changed by ${country.updatedBy}.` : ""}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={country.enabled}
                aria-label={`${country.name} ${country.enabled ? "on" : "off"}`}
                disabled={busy !== null || !migrationApplied}
                onClick={() => void toggle(country)}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${country.enabled ? "bg-emerald-500" : "bg-slate-300"}`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${country.enabled ? "left-6" : "left-1"}`}
                />
              </button>
            </div>
          ))
        )}
      </div>

      <div className={card}>
        <h3 className="text-base font-semibold text-slate-900">Business verifications</h3>
        <p className="mt-1 text-xs text-slate-500">
          Every workspace's verification requests, newest first. Customers follow
          their own status on the Phone Numbers page and are notified on a decision.
        </p>
        {verifications.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">No verifications yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {verifications.map((row) => (
              <li key={row.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {row.organizationName || row.businessName} · {row.countryName}
                  </p>
                  <p className="text-xs text-slate-500">
                    Started {new Date(row.createdAt).toLocaleDateString()}
                    {row.submittedAt ? ` · submitted ${new Date(row.submittedAt).toLocaleDateString()}` : ""}
                    {row.decidedAt ? ` · decided ${new Date(row.decidedAt).toLocaleDateString()}` : ""}
                    {row.rejectionReason ? ` · ${row.rejectionReason}` : ""}
                  </p>
                </div>
                <span
                  className={`w-fit shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_TONE[row.status] || STATUS_TONE.draft}`}
                >
                  {row.status.replace("_", " ")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default NumberCountriesAdmin;
