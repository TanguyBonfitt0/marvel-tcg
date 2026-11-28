import type { Metadata } from 'next';
import {
  Anton,
  Barlow_Condensed,
  Plus_Jakarta_Sans,
  JetBrains_Mono,
} from 'next/font/google';
import './globals.css';

const anton = Anton({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-marvel-logo',
  display: 'swap',
});

const barlowCondensed = Barlow_Condensed({
  weight: ['600', '700', '800', '900'],
  style: ['normal', 'italic'],
  subsets: ['latin', 'latin-ext'],
  variable: '--font-display',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin', 'latin-ext'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  weight: ['500', '700'],
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'MARVEL TCG — Boosters Officiels & Album Collector',
  description:
    'Déchire de véritables boosters métallisés Marvel, collectionne les héros et vilains iconiques en édition holographique et forge tes doublons au QG S.H.I.E.L.D.',
  icons: {
    icon: '/marvel.ico',
    shortcut: '/favicon.ico',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`dark ${anton.variable} ${barlowCondensed.variable} ${jakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-[#07080c] text-zinc-100 antialiased min-h-screen selection:bg-[#ec1d24] selection:text-white">
        {children}
      </body>
    </html>
  );
}