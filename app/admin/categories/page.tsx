import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Підгрупи запчастин',
};

export default function Page() {
  return <PageClient />;
}
