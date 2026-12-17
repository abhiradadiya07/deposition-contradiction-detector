import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
// Fonts are bundled, so the app looks right without a connection to a font service.
import "@fontsource-variable/public-sans";
import "@fontsource-variable/source-serif-4";
import "./globals.css";

export const metadata: Metadata = {
  title: "Deposition contradictions",
  description: "Compare two depositions from one witness and see where the story changed.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#16233b" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
