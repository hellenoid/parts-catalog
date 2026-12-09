import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Telegram',
};

export default function Page() {
  return <PageClient />;
}
