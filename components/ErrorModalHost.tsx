import React, { useEffect, useRef, useState } from "react";
import { ERROR_MODAL_EVENT, ErrorModalDetail } from "../lib/errorModal";

/**
 * The single popup every error is shown in (see lib/errorModal.ts). Mounted
 * once at the app root so it works on every page, including Super Admin.
 * Repeats of the same message within a moment are collapsed into one.
 */
const ErrorModalHost: React.FC = () => {
  const [current, setCurrent] = useState<ErrorModalDetail | null>(null);
  const lastRef = useRef<{ message: string; at: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const onError = (event: Event) => {
      const detail = (event as CustomEvent<ErrorModalDetail>).detail;
      if (!detail?.message) return;
      const now = Date.now();
      if (lastRef.current && lastRef.current.message === detail.message && now - lastRef.current.at < 1500) {
        return;
      }
      lastRef.current = { message: detail.message, at: now };
      setCurrent(detail);
    };
    window.addEventListener(ERROR_MODAL_EVENT, onError);
    return () => window.removeEventListener(ERROR_MODAL_EVENT, onError);
  }, []);

  useEffect(() => {
    if (!current) return;
    buttonRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCurrent(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current]);

  if (!current) return null;

  return (
    <div
      className="fixed inset-0 z-[400] flex items-center justify-center bg-slate-950/50 px-4 py-6 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setCurrent(null);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="error-modal-title"
        aria-describedby="error-modal-message"
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <i className="fa-sharp fa-solid fa-circle-exclamation" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="error-modal-title" className="text-base font-black text-slate-900">
              {current.title || "Something went wrong"}
            </h2>
            <p
              id="error-modal-message"
              className="mt-1.5 whitespace-pre-line break-words text-sm leading-6 text-slate-600"
            >
              {current.message}
            </p>
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <button
            ref={buttonRef}
            type="button"
            onClick={() => setCurrent(null)}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-black text-white hover:bg-amber-600"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

export default ErrorModalHost;
