import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CompareView } from '@/components/compare/CompareView';

export const metadata: Metadata = {
  title: 'Compare scans',
  description: 'Diff two browser fingerprint scans side by side: score, findings and every changed value.',
};

export default function ComparePage() {
  return (
    <Suspense>
      <CompareView />
    </Suspense>
  );
}
