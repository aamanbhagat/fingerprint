import { score } from '@prism/scoring';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getScan } from '@/lib/scans';
import { SharedReport } from '@/components/scan/SharedReport';
import { VERDICTS } from '@prism/scoring';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const scan = await getScan(id);
  if (!scan) return { title: 'Report not found' };
  const report = score(scan.results, { complete: true, now: new Date(scan.createdAt) });
  return {
    title: `Report ${id}: ${report.score}/100`,
    description: `${VERDICTS[report.verdict].label}. ${report.summary}`,
    robots: { index: false },
  };
}

export default async function SharedReportPage({ params }: Props) {
  const { id } = await params;
  const scan = await getScan(id);
  if (!scan) notFound();
  return <SharedReport scan={scan} />;
}
