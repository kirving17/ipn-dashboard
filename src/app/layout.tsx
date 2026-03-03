import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IPN Dashboard",
  description: "Liga de Física - IPN",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100">
        {children}
      </body>
    </html>
  );
}
