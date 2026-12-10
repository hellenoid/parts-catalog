import type { Metadata } from 'next';
import PageClient from './page-client';

export const metadata: Metadata = {
  title: 'Запчастини (деталі)',
};

export default function Page() {
  return <PageClient />;
}
