import type { Metadata } from 'next';
import {
  Anton,
  Barlow_Condensed,
  Plus_Jakarta_Sans,
  JetBrains_Mono,
} from 'next/font/google';
import './globals.css';
import { CookieConsentBanner } from '@/components/rgpd/CookieConsentBanner';
import { SiteFooter } from '@/components/rgpd/SiteFooter';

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
  title: 'MARVEL TCG : DOOMSDAY — Compte à Rebours 16 Décembre & Boosters Comics',
  description:
    'Édition spéciale Avengers : Doomsday (16 décembre). Suis la Doomsday Clock en direct, déchire de véritables boosters métallisés Marvel Comics et prépare ton escouade face à Fatalis.',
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
      <body className="bg-[#040906] text-zinc-100 antialiased min-h-screen flex flex-col selection:bg-[#16a34a] selection:text-white">
        <div className="flex-1">{children}</div>
        <SiteFooter />
        <CookieConsentBanner />
      </body>
    </html>
  );
}