import { getPublicConfig } from '@/lib/config';
import { Scanner } from '@/components/scan/Scanner';
import { Explainer } from '@/components/Explainer';

export const dynamic = 'force-dynamic';

export default function Home() {
  const cfg = getPublicConfig();
  return (
    <>
      <Scanner
        config={{ collectorUrl: cfg.collectorUrl, dnsLeakZone: cfg.dnsLeakZone, stunUrl: cfg.stunUrl }}
        sharingEnabled={cfg.sharingEnabled}
      />
      <Explainer />
    </>
  );
}
