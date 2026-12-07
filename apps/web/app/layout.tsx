import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from '@/components/Providers';
import { Header } from '@/components/ui/Header';
import { Footer } from '@/components/ui/Footer';

export const metadata: Metadata = {
  title: { default: 'Prism: browser fingerprint & anonymity scanner', template: '%s · Prism' },
  description:
    'See exactly what websites can learn about your browser: IP, WebRTC and DNS leaks, TLS/JA4 and HTTP/2 fingerprints, canvas/WebGL/audio, bot detection, with a clear explanation and fix for every issue.',
  applicationName: 'Prism',
  openGraph: { type: 'website', siteName: 'Prism' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fafafa' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0c10' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen font-sans">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow dark:focus:bg-zinc-900">
          Skip to content
        </a>
        <Providers>
          <Header />
          <main id="main" className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
            {children}
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
