import { isPrivateIp } from '@prism/probes';
import { defineRules, fail, pass, primaryLang, skip, warn } from './helpers';

export const networkRules = defineRules([
  {
    id: 'net.tor',
    category: 'network',
    severity: 'high',
    weight: 25,
    title: 'Tor exit node',
    why: 'Your IP address is a public Tor exit relay. Almost every anti-fraud system treats Tor traffic as high risk, and many sites block it.',
    fix: 'That is expected if you are deliberately using Tor Browser. For everyday browsing, connect directly or through a residential connection.',
    probes: ['collector'],
    evaluate(ctx) {
      const ip = ctx.get('collector')?.ip;
      if (!ip || ip.isTor === undefined) return skip();
      return ip.isTor ? fail(`${ip.ip} is listed as a Tor exit node`, { ip: ip.ip }) : pass('Not a Tor exit node');
    },
  },
  {
    id: 'net.datacenter',
    category: 'network',
    severity: 'high',
    weight: 15,
    title: 'Datacenter / hosting IP',
    why: 'Real users connect from home ISPs and mobile carriers. An IP owned by a cloud or hosting provider is a strong sign of a VPN, proxy, VPS or bot.',
    fix: 'Use a residential or mobile connection, or a residential proxy if you need a different exit location.',
    probes: ['collector'],
    evaluate(ctx) {
      const ip = ctx.get('collector')?.ip;
      if (!ip || ip.isDatacenter === undefined) return skip('IP intelligence unavailable');
      return ip.isDatacenter
        ? fail(`AS${ip.asn ?? '?'} ${ip.org ?? ''} is a hosting provider`.trim(), { asn: ip.asn, org: ip.org })
        : pass(`AS${ip.asn ?? '?'} ${ip.org ?? ''}`.trim());
    },
  },
  {
    id: 'net.vpn',
    category: 'network',
    severity: 'medium',
    weight: 10,
    title: 'Known VPN or proxy network',
    why: 'The IP belongs to a network that is heavily used by commercial VPN and proxy services.',
    fix: 'Switch to a residential exit node, or disconnect the VPN on sites that penalise it.',
    probes: ['collector'],
    evaluate(ctx) {
      const ip = ctx.get('collector')?.ip;
      if (!ip || (ip.isVpn === undefined && ip.isProxy === undefined)) return skip();
      return ip.isVpn || ip.isProxy
        ? fail(`AS${ip.asn ?? '?'} ${ip.org ?? ''} is associated with VPN/proxy services`.trim(), { asn: ip.asn })
        : pass('No VPN/proxy network association');
    },
  },
  {
    id: 'net.proxyHeaders',
    category: 'network',
    severity: 'medium',
    weight: 12,
    title: 'Proxy headers present',
    why: 'Your request carried headers such as Via or X-Forwarded-For that proxies add. They reveal that a proxy sits in between, and sometimes leak your original IP.',
    fix: 'Configure the proxy as an anonymous/elite proxy so it strips forwarding headers.',
    probes: ['collector'],
    evaluate(ctx) {
      const c = ctx.get('collector');
      if (!c) return skip();
      if (c.source === 'echo') return skip('Requires the direct network collector');
      return c.proxyHeaders?.length
        ? fail(`Found ${c.proxyHeaders.join(', ')}`, { headers: c.proxyHeaders })
        : pass('No forwarding headers');
    },
  },
  {
    id: 'net.webrtcLeak',
    category: 'network',
    severity: 'critical',
    weight: 25,
    title: 'WebRTC leaks a different public IP',
    why: 'WebRTC talks to STUN servers outside your proxy, so it can reveal the real IP behind a VPN or proxy. Any site can read it with a few lines of JavaScript.',
    fix: 'Turn on WebRTC leak protection (uBlock Origin → "Prevent WebRTC from leaking local IP addresses"), set Firefox media.peerconnection.enabled = false, or use a VPN client with leak protection.',
    probes: ['webrtc', 'collector'],
    evaluate(ctx) {
      const rtc = ctx.get('webrtc');
      const ip = ctx.get('collector')?.ip?.ip;
      if (!rtc) return skip('WebRTC unavailable, which also means it cannot leak');
      if (!ip) return skip('HTTP IP unknown');
      const sameFamily = (a: string) => a.includes(':') === ip.includes(':');
      const leaked = rtc.publicIps.filter((a) => a !== ip && sameFamily(a));
      if (leaked.length) return fail(`WebRTC exposes ${leaked.join(', ')} while HTTP shows ${ip}`, { leaked, httpIp: ip });
      return pass(rtc.publicIps.length ? 'WebRTC public IP matches your HTTP IP' : 'No public IP exposed via WebRTC');
    },
  },
  {
    id: 'net.webrtcLocal',
    category: 'network',
    severity: 'low',
    weight: 4,
    title: 'WebRTC exposes local network addresses',
    why: 'Your LAN or VPN-interface addresses are visible to scripts. This adds identifying entropy and can reveal that a VPN interface exists.',
    fix: 'Use a browser that hides host candidates behind mDNS (the default in modern Chrome and Safari), or disable non-proxied UDP.',
    probes: ['webrtc'],
    evaluate(ctx) {
      const rtc = ctx.get('webrtc');
      if (!rtc) return skip();
      const local = rtc.localIps.filter(isPrivateIp);
      return local.length ? warn(`Local addresses visible: ${local.join(', ')}`, { local }) : pass(rtc.mdns ? 'Host candidates hidden via mDNS' : 'No local addresses exposed');
    },
  },
  {
    id: 'net.dnsLeak',
    category: 'network',
    severity: 'medium',
    weight: 10,
    title: 'DNS resolver located elsewhere',
    why: 'Your DNS lookups are answered by resolvers in a different country than your IP address. That usually means DNS bypasses your VPN or proxy and reveals your ISP or real location.',
    fix: 'Enable DNS leak protection in your VPN client, or set DNS-over-HTTPS in the browser to a resolver reachable through the tunnel.',
    probes: ['dnsLeak', 'collector'],
    evaluate(ctx) {
      const d = ctx.get('dnsLeak');
      const cc = ctx.get('collector')?.ip?.countryCode;
      if (!d) return skip('DNS leak test not available');
      if (!d.resolvers.length) return skip('No resolvers observed');
      if (!cc) return skip('IP country unknown');
      const foreign = d.resolvers.filter((r) => r.countryCode && r.countryCode !== cc);
      if (foreign.length === d.resolvers.length)
        return warn(`All resolvers are outside ${cc}: ${foreign.map((r) => `${r.ip} (${r.countryCode})`).join(', ')}`, { resolvers: d.resolvers });
      if (foreign.length) return warn(`${foreign.length} of ${d.resolvers.length} resolvers are outside ${cc}`, { resolvers: d.resolvers });
      return pass(`${d.resolvers.length} resolver(s), all in ${cc}`);
    },
  },
  {
    id: 'net.acceptLanguage',
    category: 'consistency',
    severity: 'high',
    weight: 12,
    title: 'Accept-Language header ≠ JavaScript languages',
    why: 'The language your browser sends in HTTP headers should match navigator.languages. A mismatch means one of them was spoofed.',
    fix: 'Change the language in browser settings rather than with an extension, or make your antidetect profile set both.',
    probes: ['collector', 'navigator'],
    evaluate(ctx) {
      const header = ctx.header('accept-language');
      const n = ctx.get('navigator');
      if (!header || !n) return skip();
      const headerPrimary = primaryLang(header.split(',')[0]);
      const jsPrimary = primaryLang(n.languages[0] ?? n.language);
      return headerPrimary === jsPrimary
        ? pass(`Both report "${headerPrimary}"`)
        : fail(`Header says "${header.split(',')[0]}", JavaScript says "${n.languages[0] ?? n.language}"`, { header, languages: n.languages });
    },
  },
  {
    id: 'net.uaHeader',
    category: 'consistency',
    severity: 'critical',
    weight: 20,
    title: 'HTTP User-Agent ≠ navigator.userAgent',
    why: 'The User-Agent your browser sends over the network differs from the one JavaScript reports. That is a sure sign of a spoofing extension that patches only one side.',
    fix: 'Use a tool that changes the UA at the browser level, so headers and JavaScript stay in sync.',
    probes: ['collector', 'navigator'],
    evaluate(ctx) {
      const header = ctx.header('user-agent');
      const n = ctx.get('navigator');
      if (!header || !n) return skip();
      return header === n.userAgent ? pass('Identical') : fail('Values differ', { header, javascript: n.userAgent });
    },
  },
]);
