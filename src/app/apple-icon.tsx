import { ImageResponse } from "next/og";
import { BRAND_INK, BRAND_MARK_DATA_URI } from "~/lib/brand-mark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iOS. iOS rounds the corners itself, so it's square. */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BRAND_INK,
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: rendered to a PNG by next/og, not the DOM */}
      <img src={BRAND_MARK_DATA_URI} width={132} height={132} alt="" />
    </div>,
    size,
  );
}
