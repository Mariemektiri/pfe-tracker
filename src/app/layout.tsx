import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// `wdth` permet d'élargir les titres sans charger une seconde police.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  title: "PFE Tracker",
  description:
    "Candidatures, relances, entretiens et CV : toute votre recherche de stage de fin d'études au même endroit.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${archivo.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
