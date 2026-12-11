import type { Metadata, Viewport } from "next";
import { GeistSerif } from "geist/font/serif";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ||
      "https://web-production-5a0c6382.up.railway.app"
  ),
  title: "Atlas Fizyki — interaktywna mapa wzorów i modelowanie",
  description:
    "Narzędzie canvasowe do nauki fizyki: wzory LaTeX z objaśnieniami, symulacje w czasie rzeczywistym, generowanie zadań AI i modelowanie rozwiązań.",
  applicationName: "Atlas Fizyki",
  appleWebApp: {
    capable: true,
    title: "Atlas Fizyki",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "Atlas Fizyki — interaktywna mapa wzorów i modelowanie",
    description:
      "Narzędzie canvasowe do nauki fizyki: wzory LaTeX z objaśnieniami, symulacje w czasie rzeczywistym, generowanie zadań AI i modelowanie rozwiązań.",
    type: "website",
    locale: "pl_PL",
    siteName: "Atlas Fizyki",
  },
  twitter: {
    card: "summary_large_image",
    title: "Atlas Fizyki — interaktywna mapa wzorów i modelowanie",
    description:
      "Narzędzie canvasowe do nauki fizyki: wzory LaTeX z objaśnieniami, symulacje w czasie rzeczywistym, generowanie zadań AI i modelowanie rozwiązań.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#ECECEB",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl" className={`${GeistSerif.variable} h-full antialiased`}>
      <body className="h-full overflow-hidden bg-[#ECECEB] text-[#111111] font-normal text-ui tracking-[0.015em] md:tracking-[0.025em]">
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
