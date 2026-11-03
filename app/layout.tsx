import { Providers } from './providers';
import Navigation from './components/Navigation';
import { headers } from 'next/headers';
import './globals.css';

export const metadata = {
  title: 'Каталог AT',
  description: 'Каталог запчастин та автомобілів',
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
      </head>
      <body suppressHydrationWarning>
        <Providers>
          <Navigation>
            {children}
          </Navigation>
        </Providers>
      </body>
    </html>
  );
} 