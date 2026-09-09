import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans_Thai, Press_Start_2P } from "next/font/google";
import "./globals.css";

const pressStart = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-press-start",
  display: "swap",
});

// Silkscreen looked the part but was unreadable below 12px. Plex Mono keeps the
// terminal feel for labels and numbers while staying legible at small sizes, and it
// is the same family as the Thai body face.
const plexMono = IBM_Plex_Mono({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-plex-mono",
  display: "swap",
});

const plexThai = IBM_Plex_Sans_Thai({
  weight: ["400", "500", "600", "700"],
  subsets: ["thai", "latin"],
  variable: "--font-plex-thai",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BZAAS",
  description: "BaZi as a Service. Summon your chart, build your party.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${pressStart.variable} ${plexMono.variable} ${plexThai.variable}`}>
      <body>{children}</body>
    </html>
  );
}
