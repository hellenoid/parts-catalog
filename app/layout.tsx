import { Providers } from './providers';
import Navigation from './components/Navigation';
import { headers } from 'next/headers';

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
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#00FF00" />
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