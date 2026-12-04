import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata = { title: "PIN — Comércio exterior" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <header className="topo">
          <span className="marca">PIN · Comércio exterior</span>
          <nav aria-label="Principal">
            <Link href="/">Visão geral</Link>
            <Link href="/cadeia">Cadeia produtiva</Link>
          </nav>
        </header>
        <main className="pagina">{children}</main>
      </body>
    </html>
  );
}
