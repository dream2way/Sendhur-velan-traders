import type { Metadata } from "next";
import { FirebaseProvider } from "@/components/firebase-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sendhur Velan Traders | Premium Sleep Systems",
  description: "Luxury mattresses and restorative sleep systems.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <FirebaseProvider />
        {children}
      </body>
    </html>
  );
}
