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
import { DisplayModeProvider } from '@/components/providers/DisplayModeProvider';

const anton = Anton({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-marvel-logo',
  display: 'swap',
});

const barlowCondensed = Barlow_Condensed({
  weight: ['700', '800', '900'],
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

function getSupabaseOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export const viewport: Viewport = {
  themeColor: '#07090f',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'MARVEL TCG — Boosters, Collection & Arène Marvel Comics',
  description:
    'Ouvre tes boosters Marvel Comics, collectionne tes héros et vilains favoris, échange tes doublons et affronte d’autres joueurs dans l’Arène.',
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
  const supabaseOrigin = getSupabaseOrigin();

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
        {supabaseOrigin && (
          <>
            <link
              rel="preconnect"
              href={supabaseOrigin}
              crossOrigin="anonymous"
            />
            <link rel="dns-prefetch" href={supabaseOrigin} />
          </>
        )}
      </head>
      <body className="bg-[#07090f] text-zinc-100 antialiased min-h-screen flex flex-col selection:bg-[#ec1d24] selection:text-white">
        <DisplayModeProvider>
          <div className="flex-1">{children}</div>
          <SiteFooter />
          <MobilePwaInstallPrompt />
          <CookieConsentBanner />
        </DisplayModeProvider>
      </body>
    </html>
  );
}