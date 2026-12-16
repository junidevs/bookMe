import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Document } from '../../site/Document.tsx';

export const metadata: Metadata = {
  title: 'Studio Fala · bookMe',
  description: 'Book a visit at Studio Fala: haircut, colouring, blow-dry.',
};

export default function Layout({ children }: { children: ReactNode }) {
  return <Document lang="en">{children}</Document>;
}
