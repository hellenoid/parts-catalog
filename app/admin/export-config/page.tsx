import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Налаштування експорту CSV',
};

export default function Page() {
  return <PageClient />;
}
