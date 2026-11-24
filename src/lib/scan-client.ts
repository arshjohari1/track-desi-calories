import { NETWORK_ERROR_MESSAGE } from "~/lib/action-client";
import { storableImage } from "~/lib/image-limits";

/**
 * Browser-side helpers shared by the meal-photo and nutrition-label scan flows.
 * Only imported by client components, so it ships to the browser bundle.
 */

/**
 * Redraws a data URL at a smaller max dimension and re-encodes it as JPEG.
 * Returns the input unchanged if the browser can't decode/redraw it, so every
 * caller degrades to "no shrink" rather than "no image".
 */
async function resizeDataUrl(
  dataUrl: string,
  maxDim: number,
  quality: number,
): Promise<string> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Could not load that image."));
      image.src = dataUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", quality);
  } catch {
    return dataUrl;
  }
}

/**
 * Shrinks a photo to a max dimension and re-encodes as JPEG so the upload stays
 * small (phone photos are often several MB).
 *
 * Labels pass a larger `maxDim`/`quality` than plates: the fine print has to stay
 * legible for the model to read the numbers accurately.
 *
 * This size is what we send to the AI, not what we persist — see
 * `dataUrlToThumbnail`.
 */
export async function fileToCompressedDataUrl(
  file: File,
  maxDim = 1024,
  quality = 0.85,
): Promise<string> {
  if (file.size > 25_000_000) {
    throw new Error("That photo is too large. Choose an image under 25 MB.");
  }
  const originalDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });

  const compressed = await resizeDataUrl(originalDataUrl, maxDim, quality);
  // Failed browser decoding must not send an original HEIC/large phone photo
  // to a host that will reject it before our route can return a useful error.
  if (!compressed.startsWith("data:image/jpeg;base64,")) {
    throw new Error(
      "This photo couldn't be converted. Try a JPEG, PNG, or WebP image instead.",
    );
  }
  if (compressed.length > 3_500_000) {
    throw new Error(
      "That photo is still too large after compression. Try a smaller image.",
    );
  }
  return compressed;
}

/**
 * Shrinks an already-compressed data URL down to the size we actually display.
 *
 * Meal photos are only ever rendered in a 48px slot, but we used to persist the
 * full 1024px version — a ~250 KB base64 string per row, read back on every logs
 * page view. 320px covers that slot at 3x DPR with room for a larger view later,
 * and lands around 20-30 KB instead.
 */
export async function dataUrlToThumbnail(
  dataUrl: string,
): Promise<string | null> {
  // Step down only for unusual images; a typical photo fits on the first try.
  // If the browser can't redraw it at all, keep the meal and drop the photo.
  for (const [maxDim, quality] of [
    [320, 0.8],
    [320, 0.6],
    [240, 0.6],
    [160, 0.5],
  ]) {
    const thumbnail = storableImage(
      await resizeDataUrl(dataUrl, maxDim, quality),
    );
    if (thumbnail) return thumbnail;
  }
  return null;
}

/**
 * An error from a scan API call. Carries the response `status` and the optional
 * machine-readable `code` (e.g. "scan_limit") so callers can branch — showing an
 * upgrade prompt for a hit daily limit versus a generic failure.
 */
export class ScanRequestError extends Error {
  code?: string;
  status: number;
  /** Seconds until a retry is allowed (Premium fair-use spacing). */
  retryAfterSeconds?: number;
  constructor(
    message: string,
    status: number,
    code?: string,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ScanRequestError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    // fetch only rejects when there's no response at all; its own message
    // ("Failed to fetch", "Load failed"…) means nothing to a user.
    throw new ScanRequestError(NETWORK_ERROR_MESSAGE, 0, "network");
  }
  const data = (await res.json().catch(() => ({}))) as Partial<T> & {
    error?: string;
    code?: string;
    retryAfterSeconds?: number;
  };
  if (!res.ok) {
    throw new ScanRequestError(
      data.error ?? "Something went wrong. Please try again.",
      res.status,
      data.code,
      typeof data.retryAfterSeconds === "number"
        ? data.retryAfterSeconds
        : undefined,
    );
  }
  return data as T;
}
