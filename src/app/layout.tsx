import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { BOOT_SCRIPT } from "~/components/landing/intro-curtain";
import { SITE_NAME } from "~/lib/site";
import { siteUrl } from "~/lib/site-url";
import { cn } from "~/lib/utils";
import { ThemeProvider } from "./theme-provider";
import "./globals.css";

/* Three faces, each with one job:
   - Geist: every UI string and body copy.
   - Instrument Serif (italic): the display accent inside headlines.
   - Geist Mono: eyebrows, numbers in instrument-style readouts. */
const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});
const instrument = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument",
});

const DESCRIPTION =
  "Snap a photo of your dal, biryani or roti and get calorie and macro estimates tuned for South Asian home cooking.";

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: {
    default: `${SITE_NAME} · Calorie tracking for desi food`,
    template: `%s · ${SITE_NAME}`,
  },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: `${SITE_NAME} · Calorie tracking for desi food`,
    description: DESCRIPTION,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} · Calorie tracking for desi food`,
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf7f2" },
    { media: "(prefers-color-scheme: dark)", color: "#14110e" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(geist.variable, geistMono.variable, instrument.variable)}
    >
      <head>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static, first-party boot script that must run before paint
          dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }}
        />
      </head>
      <body className="grain font-sans">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
