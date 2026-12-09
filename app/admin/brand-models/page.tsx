import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Марки та моделі',
};

export default function Page() {
  return <PageClient />;
}
