import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Витрати на рекламу',
};

export default function Page() {
  return <PageClient />;
}
