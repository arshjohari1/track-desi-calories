/** Keep billing returns on the browser's validated same-origin host behind a proxy. */
export function billingOrigin(req: Request): string | null {
  const url = new URL(req.url);
  const browserOrigin = req.headers.get("origin");
  if (!browserOrigin) return url.origin;
  try {
    const origin = new URL(browserOrigin);
    const host =
      req.headers.get("x-forwarded-host")?.split(",")[0].trim() ||
      req.headers.get("host") ||
      url.host;
    if (origin.origin !== browserOrigin || origin.host !== host) return null;
    if (
      origin.protocol !== "https:" &&
      !(
        origin.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
      )
    )
      return null;
    return origin.origin;
  } catch {
    return null;
  }
}
