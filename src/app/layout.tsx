import type { Metadata } from "next";
import { Barlow, Barlow_Condensed, JetBrains_Mono } from "next/font/google";
import { AppNav } from "@/components/app/app-nav";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const sans = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600"] });
const heading = Barlow_Condensed({ variable: "--font-barlow-condensed", subsets: ["latin"], weight: ["500", "600"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: { default: "FleetOS", template: "%s | FleetOS" },
  description: "Live logistics control centre for a Durban to Gauteng container haulier. Demo with fictional data.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${sans.variable} ${heading.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <AppNav />
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-3 sm:p-4">{children}</main>
        <Toaster position="bottom-right" />
      </body>
    </html>
  );
}
