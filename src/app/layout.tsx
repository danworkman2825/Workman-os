import type { Metadata, Viewport } from "next";
import { DM_Sans, Montserrat } from "next/font/google";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { NavPlaceholder } from "@/components/nav";
import { NavForViewer } from "@/components/nav-server";
import { StayCurrent } from "@/components/stay-current";
import "./globals.css";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  style: ["normal", "italic"],
});

const dmSans = DM_Sans({ variable: "--font-dm", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: "Workman OS",
  description: "The Workman family app.",
  appleWebApp: { capable: true, title: "Workman", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f3f5f2",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = (await cookies()).get("wos-theme")?.value === "dark" ? "dark" : "light";
  return (
    <html lang="en" data-theme={theme} className={`${montserrat.variable} ${dmSans.variable} h-full antialiased`}>
      <body className="min-h-full pb-[calc(56px+env(safe-area-inset-bottom))] font-sans">
        {children}
        <StayCurrent />
        <Suspense fallback={<NavPlaceholder />}>
          <NavForViewer />
        </Suspense>
      </body>
    </html>
  );
}
