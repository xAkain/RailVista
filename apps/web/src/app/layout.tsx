import type { Metadata } from "next";
import { AppStateProvider } from "@/hooks/use-preferences";
import "./globals.css";

export const metadata: Metadata = {
  title: "RailVista — Live Train Journey Companion",
  description:
    "Calm, map-first live train tracking, route analytics, and travel companion for Indian passenger rail journeys.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <AppStateProvider>{children}</AppStateProvider>
      </body>
    </html>
  );
}
