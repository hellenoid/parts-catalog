import { Providers } from './providers';
import UpdateNotification from './components/UpdateNotification';
import Navigation from './components/Navigation';

export const metadata = {
  title: 'Каталог запчастин',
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
      </head>
      <body>
        <Providers>
          <Navigation>
            {children}
          </Navigation>
          <UpdateNotification />
        </Providers>
      </body>
    </html>
  );
} 