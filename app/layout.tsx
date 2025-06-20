import { Providers } from './providers';
import UpdateNotification from './components/UpdateNotification';

export const metadata = {
  title: 'Каталог запчастин',
  description: 'Каталог запчастин для автомобілів',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru">
      <head>
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body>
        <Providers>
          {children}
          <UpdateNotification />
        </Providers>
      </body>
    </html>
  );
} 