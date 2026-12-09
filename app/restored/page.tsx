import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Автомобілі на продаж',
};

export default function Page() {
  return <PageClient />;
}
