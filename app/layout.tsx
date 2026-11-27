import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MARVEL TCG — Collection & Boosters',
  description: 'Ouvre des boosters Marvel, complète ton album et recycle tes doublons.',
};

export default function RootLayout({
                                     children,
                                   }: Readonly<{
  children: React.ReactNode;
}>) {
  return (
      <html lang="fr" className="dark">
      <body className="bg-[#09090b] text-zinc-100 antialiased min-h-screen">
      {children}
      </body>
      </html>
  );
}