import type { Metadata, Viewport } from 'next';
import {
  Anton,
  Barlow_Condensed,
  Plus_Jakarta_Sans,
  JetBrains_Mono,
} from 'next/font/google';
import './globals.css';
import { CookieConsentBanner } from '@/components/rgpd/CookieConsentBanner';
import { SiteFooter } from '@/components/rgpd/SiteFooter';
import { MobilePwaInstallPrompt } from '@/components/pwa/MobilePwaInstallPrompt';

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

export const viewport: Viewport = {
  themeColor: '#040906',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'MARVEL TCG : DOOMSDAY — Compte à Rebours 16 Décembre & Boosters Comics',
  description:
    'Édition spéciale Avengers : Doomsday (16 décembre). Suis la Doomsday Clock en direct, déchire de véritables boosters métallisés Marvel Comics et prépare ton escouade face à Fatalis.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Marvel TCG',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/marvel.ico' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [
      {
        url: '/icons/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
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
      <head>
        <link
          rel="preconnect"
          href="https://cdn.jsdelivr.net"
          crossOrigin="anonymous"
        />
        <link rel="dns-prefetch" href="https://cdn.jsdelivr.net" />
      </head>
      <body className="bg-[#040906] text-zinc-100 antialiased min-h-screen flex flex-col selection:bg-[#16a34a] selection:text-white">
        <div className="flex-1">{children}</div>
        <SiteFooter />
        <MobilePwaInstallPrompt />
        <CookieConsentBanner />
      </body>
    </html>
  );
}