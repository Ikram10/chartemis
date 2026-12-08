import type { Metadata } from "next";
import { Archivo, Cinzel, Inter, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { PNL_SCRIPT } from "@/lib/pnl-palette-script";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const cinzel = Cinzel({ variable: "--font-cinzel", subsets: ["latin"], weight: "600" });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });
// Figures (KPI numerals) are Archivo Semi-Condensed (design refresh Phase 2, Ikram 8 Dec 2026).
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Chartemis",
  description: "Quantify the hunt.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="midnight"
      suppressHydrationWarning
      className={`${inter.variable} ${cinzel.variable} ${jetbrainsMono.variable} ${archivo.variable} h-full antialiased`}
    >
      <head>
        {/* Colour-blind P&L (V1.1 P1-12): set before paint from this browser's choice. */}
        <script dangerouslySetInnerHTML={{ __html: PNL_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
