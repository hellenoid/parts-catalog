import { Providers } from './providers';
import Navigation from './components/Navigation';
import ServiceWorkerRegistration from './components/ServiceWorkerRegistration';
import { headers } from 'next/headers';
import './globals.css';

export const metadata = {
  title: 'Каталог AT',
  description: 'Каталог запчастин та автомобілів',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#000000',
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
        <meta name="color-scheme" content="dark light" />
      </head>
      <body suppressHydrationWarning>
        <Providers>
          <Navigation>
            {children}
          </Navigation>
        </Providers>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
} 