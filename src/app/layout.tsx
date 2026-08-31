import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "JobPilot — copiloto de carreira",
  description:
    "Plataforma pessoal de empregabilidade: radar de vagas, match, currículos adaptativos, simulador de entrevistas e acompanhamento de candidaturas.",
};

const themeScript = `(() => {
  try {
    const stored = localStorage.getItem("jobpilot-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = stored ?? (prefersDark ? "dark" : "dark");
    if (theme === "dark") document.documentElement.classList.add("dark");
  } catch (_) {
    document.documentElement.classList.add("dark");
  }
})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${inter.variable} antialiased`}>
        {children}
        <Toaster position="top-right" theme="system" richColors closeButton />
      </body>
    </html>
  );
}
