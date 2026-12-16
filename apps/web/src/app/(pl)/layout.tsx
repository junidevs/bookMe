import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Document } from '../../site/Document.tsx';

export const metadata: Metadata = {
  title: 'Studio Fala · bookMe',
  description: 'Umów wizytę w Studio Fala: strzyżenie, koloryzacja, modelowanie.',
};

export default function Layout({ children }: { children: ReactNode }) {
  return <Document lang="pl">{children}</Document>;
}
