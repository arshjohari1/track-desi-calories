/**
 * The LogoMark as a standalone SVG data URI, for generated images (the Apple
 * touch icon and the link-preview card) that can't use CSS variables. Colours
 * are the light/dark brand tokens from globals.css converted to hex.
 */
const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<defs><linearGradient id="s" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#edb333"/><stop offset="0.55" stop-color="#ef6c01"/><stop offset="1" stop-color="#de3d34"/>
</linearGradient></defs>
<circle cx="16" cy="16" r="14" fill="none" stroke="#f4f0e7" stroke-opacity="0.9" stroke-width="1.8"/>
<circle cx="16" cy="16" r="10.2" fill="none" stroke="#f4f0e7" stroke-opacity="0.25" stroke-width="1"/>
<circle cx="19.5" cy="13" r="5.2" fill="url(#s)"/>
<circle cx="11.2" cy="19.6" r="2.6" fill="#f4f0e7" fill-opacity="0.85"/>
<path d="M12.5 11.5c-1.2-1.1-.1-2.2-1.2-3.4" fill="none" stroke="#f4f0e7" stroke-opacity="0.6" stroke-width="1.2" stroke-linecap="round"/>
</svg>`;

export const BRAND_MARK_DATA_URI = `data:image/svg+xml;base64,${Buffer.from(MARK_SVG).toString("base64")}`;

/** The dark stage colour behind the mark. */
export const BRAND_INK = "#140e0a";
export const BRAND_CREAM = "#f4f0e7";
export const BRAND_SAFFRON = "#fa8927";
