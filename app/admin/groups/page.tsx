import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Групи запчастин',
};

export default function Page() {
  return <PageClient />;
}
