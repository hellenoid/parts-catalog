import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Посилання на avtopro.ua',
};

export default function Page() {
  return <PageClient />;
}
