/**
 * Browser-side guard for Server Action calls.
 *
 * Our actions report their own failures as `{ ok: false, error }`, but the
 * call itself rejects when the request never reaches the server (offline,
 * dropped Wi-Fi, a deploy mid-request). Unhandled, that rejection either left
 * a button stuck on "Logging…" forever or, inside a transition, threw to the
 * page's error boundary. Wrapping an action turns it into the same
 * `{ ok: false, error }` shape every caller already handles.
 */

/** Shown when a request never reaches the server. */
export const NETWORK_ERROR_MESSAGE =
  "Couldn't reach the server. Check your connection and try again.";

type NetworkFailure = { ok: false; error: string; code?: undefined };

export function withNetworkFallback<
  Args extends unknown[],
  Result extends { ok: boolean },
>(
  action: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result | NetworkFailure> {
  return async (...args) => {
    try {
      return await action(...args);
    } catch (error) {
      console.error("[server action]", error);
      return { ok: false, error: NETWORK_ERROR_MESSAGE };
    }
  };
}
