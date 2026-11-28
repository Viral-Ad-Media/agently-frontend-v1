import React, { useCallback, useEffect, useState } from "react";
import { BTN_PRIMARY, BTN_QUIET, CARD, EYEBROW } from "./BrandSurface";
import { api, apiBaseUrl } from "../services/api";
import { integrationStartHref } from "../utils/runtimeUrls";
import type { GmailConnection } from "../services/api";
import { useErrorModal } from "../lib/errorModal";

/**
 * Gmail senders on the Integrations screen. Send-only: Agently never reads
 * the inbox. One sender per business; the default is used by automations.
 */
export default function GmailSenderCard() {
  const [connections, setConnections] = useState<GmailConnection[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useErrorModal(error, () => setError(null));
  const [setupRequired, setSetupRequired] = useState(false);
  const [betaEmail, setBetaEmail] = useState("");
  const [betaState, setBetaState] = useState<"idle" | "sending" | "sent" | "already">("idle");

  const load = useCallback(async () => {
    try {
      const result = await api.getGmailConnections();
      setConnections(result.connections);
      setSetupRequired(Boolean(result.setupRequired));
    } catch (e: any) {
      setConnections([]);
      setError(e?.message || null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e: any) {
      setError(e?.message || "That didn't work. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const connect = () =>
    run("connect", async () => {
      const { url } = await api.createIntegrationStartToken("gmail");
      window.location.href = integrationStartHref(apiBaseUrl, url);
    });

  return (
    <section className={`${CARD} p-4 sm:p-5`} aria-labelledby="gmail-heading">
      <p className={EYEBROW}>Email</p>
      <h2 id="gmail-heading" className="mt-1 text-lg font-medium text-[var(--ink)]">
        Send from your Gmail
      </h2>
      <p className="mt-1 max-w-2xl text-xs leading-[1.55] text-[var(--ink-soft,#5b6170)]">
        Agently writes a personal email for each lead (a follow-up, a meeting link, a new time) and sends it from your own
        address. It can only send; it never reads your inbox.
      </p>

      {error && <p className="mt-3 text-xs font-semibold text-red-600">{error}</p>}
      {setupRequired && (
        <p className="mt-3 text-xs font-semibold text-[var(--orange-deep)]">
          Email sending isn't switched on for this server yet. An administrator needs to finish its setup.
        </p>
      )}

      <div className="mt-4 space-y-2">
        {connections === null && <p className="text-xs text-[var(--ink-soft,#5b6170)]">Loading…</p>}
        {(connections || []).map((c) => (
          <div
            key={c.id}
            className="flex flex-col gap-3 rounded-[12px] border border-[var(--line,#e6e2da)] p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[var(--ink)]">
                {c.provider_user_email || c.label}
                {c.is_default && (
                  <span className="ml-2 rounded-full bg-[var(--orange-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--orange-deep)]">
                    Default
                  </span>
                )}
              </p>
              {c.status === "needs_reconnect" && (
                <p className="mt-0.5 text-xs text-red-600">{c.last_error || "Needs to be reconnected."}</p>
              )}
              <label className="mt-2 flex items-center gap-2 text-xs text-[var(--ink)]">
                <input
                  type="checkbox"
                  checked={Boolean(c.automations?.booking_confirmation)}
                  disabled={busy !== null}
                  onChange={(e) =>
                    void run(`auto-${c.id}`, () => api.setGmailAutomations(c.id, { booking_confirmation: e.target.checked }))
                  }
                />
                Email a personal confirmation when an agent books an appointment
              </label>
            </div>
            <div className="flex shrink-0 gap-2">
              {c.status === "needs_reconnect" && (
                <button type="button" className={BTN_PRIMARY} disabled={busy !== null} onClick={() => void connect()}>
                  Reconnect
                </button>
              )}
              {!c.is_default && (
                <button
                  type="button"
                  className={BTN_QUIET}
                  disabled={busy !== null}
                  onClick={() => void run(`default-${c.id}`, () => api.setGmailDefault(c.id))}
                >
                  Make default
                </button>
              )}
              <button
                type="button"
                className={BTN_QUIET}
                disabled={busy !== null}
                onClick={() => {
                  if (window.confirm("Disconnect this Gmail? Agently will stop sending from it.")) {
                    void run(`remove-${c.id}`, () => api.disconnectGmail(c.id));
                  }
                }}
              >
                Disconnect
              </button>
            </div>
          </div>
        ))}
      </div>

      {!setupRequired && connections !== null && connections.length === 0 && (
        <div className="mt-4 rounded-[12px] border border-[var(--line,#e6e2da)] bg-[var(--orange-tint)] p-3">
          <p className="text-xs font-semibold text-[var(--ink)]">Gmail sending is in beta</p>
          <p className="mt-1 text-xs leading-[1.55] text-[var(--ink-soft,#5b6170)]">
            While Google reviews Agently, each Google account has to be approved before it can connect. Request access
            with the Gmail address you'll use; once it's approved (usually within a day), click Connect Gmail.
          </p>
          {betaState === "sent" || betaState === "already" ? (
            <p className="mt-2 text-xs font-semibold text-emerald-700">
              {betaState === "sent" ? "Request sent. We'll add this address shortly." : "This address is already requested."}
            </p>
          ) : (
            <form
              className="mt-2 flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                setError(null);
                setBetaState("sending");
                api
                  .requestGmailBetaAccess(betaEmail)
                  .then((r) => setBetaState(r.alreadyRequested ? "already" : "sent"))
                  .catch((err: any) => {
                    setBetaState("idle");
                    setError(err?.message || "Couldn't send the request. Please try again.");
                  });
              }}
            >
              <input
                type="email"
                required
                value={betaEmail}
                onChange={(e) => setBetaEmail(e.target.value)}
                placeholder="you@gmail.com"
                aria-label="Gmail address to approve"
                className="h-9 min-w-0 flex-1 rounded-[10px] border border-[var(--line,#e6e2da)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--orange)]"
              />
              <button type="submit" className={BTN_QUIET} disabled={betaState === "sending"}>
                {betaState === "sending" ? "Sending…" : "Request access"}
              </button>
            </form>
          )}
        </div>
      )}

      <button
        type="button"
        className={`${BTN_PRIMARY} mt-4`}
        disabled={busy !== null || setupRequired}
        onClick={() => void connect()}
      >
        {busy === "connect" ? "Opening Google…" : connections && connections.length > 0 ? "Add another Gmail" : "Connect Gmail"}
      </button>
    </section>
  );
}
