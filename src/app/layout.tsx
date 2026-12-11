import type { Metadata } from "next";
import { GeistSerif } from "geist/font/serif";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = {
  title: "Atlas Fizyki — interaktywna mapa wzorów i modelowanie",
  description:
    "Narzędzie canvasowe do nauki fizyki: wzory LaTeX z objaśnieniami, symulacje w czasie rzeczywistym, generowanie zadań AI i modelowanie rozwiązań.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl" className={`${GeistSerif.variable} h-full antialiased`}>
      <body className="h-full overflow-hidden bg-[#ECECEB] text-[#111111] font-normal text-[16px] tracking-[0.025em]">
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
