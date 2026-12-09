import type { Viewport } from 'next';
import { Providers } from './providers';
import Navigation from './components/Navigation';
import ShipmentAttentionBadge from './components/ShipmentAttentionBadge';
import ServiceWorkerRegister from './components/ServiceWorkerRegister';
import { headers } from 'next/headers';
import './globals.css';

export const metadata = {
  title: {
    template: '%s - Каталог AT',
    default: 'Каталог AT',
  },
  description: 'Каталог запчастин та автомобілів',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Каталог AT',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#0f172a',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="uk">
      <head>
        <link rel="icon" href="/favicon.ico" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content="#0f172a" />
        <meta name="color-scheme" content="dark light" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Каталог AT" />
        <link rel="apple-touch-icon" href="/icon-192x192.png" />
      </head>
      <body suppressHydrationWarning>
        <Providers>
          <Navigation>
            {children}
          </Navigation>
          <ShipmentAttentionBadge />
          <ServiceWorkerRegister />
        </Providers>
      </body>
    </html>
  );
} 