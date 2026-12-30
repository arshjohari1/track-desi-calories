import { ImageResponse } from "next/og";
import {
  BRAND_CREAM,
  BRAND_INK,
  BRAND_MARK_DATA_URI,
  BRAND_SAFFRON,
} from "~/lib/brand-mark";
import { SITE_NAME } from "~/lib/site";

export const alt = `${SITE_NAME}: calorie tracking for desi food`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The card shown when a link to the site is shared (iMessage, Slack, X…). */
export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        background: `radial-gradient(circle at 85% 10%, rgba(250,137,39,0.35), transparent 55%), ${BRAND_INK}`,
        color: BRAND_CREAM,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        {/* biome-ignore lint/performance/noImgElement: rendered to a PNG by next/og, not the DOM */}
        <img src={BRAND_MARK_DATA_URI} width={88} height={88} alt="" />
        <div style={{ display: "flex", fontSize: 44, fontWeight: 600 }}>
          TrackDesi
          <span style={{ color: BRAND_SAFFRON }}>Calories</span>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div
          style={{
            display: "flex",
            fontSize: 76,
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: -2,
          }}
        >
          Calorie tracking that knows desi food.
        </div>
        <div style={{ display: "flex", fontSize: 32, opacity: 0.72 }}>
          Snap your dal, biryani or roti. Get macros tuned for South Asian home
          cooking.
        </div>
      </div>
    </div>,
    size,
  );
}
