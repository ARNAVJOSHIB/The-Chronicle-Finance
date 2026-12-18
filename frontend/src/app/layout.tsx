import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL('https://thechronicle.finance'),
  title: "Chronicle Finance — A Living Financial Publication",
  description: "Where models become research articles and simulations become interactive analytical experiences. Quantitative research, probabilistic intelligence, and editorial insight.",
  keywords: "financial models, quantitative research, Monte Carlo, portfolio optimization, value at risk, simulation, editorial finance",
};

// This is a Server Component - ToastProvider needs to be a client component
// We'll wrap children with a client wrapper
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full font-body text-ink bg-paper" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
