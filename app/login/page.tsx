import type { Metadata } from 'next';
import PageClient from './page-client';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Вхід',
};

export default function Page() {
  return <PageClient />;
}
