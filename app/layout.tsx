import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Fx } from "@/components/fx";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "DepShield",
  description: "Dependency reachability and vulnerability analysis console",
};

// Runs before paint so a stored light preference does not flash dark.
const THEME_SCRIPT = `try{if(localStorage.getItem("depshield-theme")==="light")document.documentElement.classList.remove("dark")}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <Fx />
        {children}
      </body>
    </html>
  );
}
