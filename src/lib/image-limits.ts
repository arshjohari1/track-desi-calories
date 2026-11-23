/**
 * The largest photo the app stores in a database row (meals.image_url,
 * kitchen_dishes.thumb_url), as a base64 data URL length in characters/bytes.
 *
 * Stored photos are 320px display thumbnails made in the browser. Real photos
 * land around 15-30 KB, and even pure random noise (the worst case for JPEG)
 * peaks near 80 KB, so users never meet this limit. It exists to stop direct
 * Data API writes from filling the database. The database enforces the same
 * number; see the limit_stored_image_size migration.
 */
export const MAX_STORED_IMAGE_LENGTH = 100_000;

/** A photo safe to store, or null so the meal/dish is kept without it. */
export function storableImage(image: string | null | undefined): string | null {
  return typeof image === "string" &&
    image.length <= MAX_STORED_IMAGE_LENGTH &&
    /^data:image\/(?:jpeg|png|webp);base64,/.test(image)
    ? image
    : null;
}
