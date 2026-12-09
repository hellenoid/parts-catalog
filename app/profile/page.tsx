import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Профіль',
};

export default function Page() {
  return <PageClient />;
}
