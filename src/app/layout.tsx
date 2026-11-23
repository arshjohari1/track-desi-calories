import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { BOOT_SCRIPT } from "~/components/landing/intro-curtain";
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

export const metadata: Metadata = {
  title: "Track Desi Calories",
  description: "Track your calories from South Asian cuisine",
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
