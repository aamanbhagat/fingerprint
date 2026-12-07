import type { Report } from '@prism/scoring';
import { VERDICTS } from '@prism/scoring';

export function reportToMarkdown(report: Report, meta: { url?: string; at: number }): string {
  const issues = report.findings.filter((f) => f.status === 'fail' || f.status === 'warn');
  const lines = [
    `# Prism scan: ${report.score}/100 (${VERDICTS[report.verdict].label})`,
    '',
    `_${new Date(meta.at).toUTCString()}_${meta.url ? ` · ${meta.url}` : ''}`,
    '',
    '| Category | Score |',
    '|---|---|',
    ...report.categories.map((c) => `| ${c.label} | ${c.score} |`),
    '',
    issues.length ? `## ${issues.length} issue(s)` : '## No issues found',
    '',
    ...issues.flatMap((f) => [
      `### ${f.status === 'fail' ? '❌' : '⚠️'} ${f.title} (−${f.deduction})`,
      '',
      f.detail ? `**Observed:** ${f.detail}` : '',
      '',
      `**Why it matters:** ${f.why}`,
      '',
      `**How to fix:** ${f.fix}`,
      '',
    ]),
  ];
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}
