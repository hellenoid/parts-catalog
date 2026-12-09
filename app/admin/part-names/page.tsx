import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Довідник найменувань',
};

export default function Page() {
  return <PageClient />;
}
