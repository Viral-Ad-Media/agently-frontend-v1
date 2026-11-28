import { useLayoutEffect, useRef } from "react";

/**
 * App-wide error popup.
 *
 * Errors used to appear as a banner or toast at the top of the page, which is
 * invisible when the user has scrolled down to the button they pressed. Every
 * error now opens one centred popup instead (ErrorModalHost, mounted once in
 * App), so it is seen wherever the user is on the page.
 *
 *   reportError("Something failed")            from any handler
 *   useErrorModal(error, () => setError(""))   for pages that keep an error
 *                                              string in state: the popup
 *                                              opens and the inline banner is
 *                                              cleared before it ever paints
 */

export const ERROR_MODAL_EVENT = "agently:error-modal";

export type ErrorModalDetail = {
  message: string;
  title?: string;
};

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  if (typeof error === "string") return error.trim() || fallback;
  if (error instanceof Error) return error.message || fallback;
  const message = (error as { message?: unknown })?.message;
  return typeof message === "string" && message.trim() ? message : fallback;
}

export function reportError(error: unknown, title?: string) {
  if (typeof window === "undefined") return;
  const message = errorMessage(error);
  window.dispatchEvent(
    new CustomEvent<ErrorModalDetail>(ERROR_MODAL_EVENT, {
      detail: { message, title },
    }),
  );
}

/**
 * Route a page's error state into the popup. The layout effect runs before
 * the browser paints, so clearing the state means the old inline banner never
 * shows — the popup replaces it rather than duplicating it.
 */
export function useErrorModal(
  error: unknown,
  clear?: () => void,
  title?: string,
) {
  const clearRef = useRef(clear);
  clearRef.current = clear;
  useLayoutEffect(() => {
    if (!error) return;
    reportError(error, title);
    clearRef.current?.();
  }, [error, title]);
}
