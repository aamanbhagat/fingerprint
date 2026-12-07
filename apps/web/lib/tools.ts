export interface ToolDef {
  slug: string;
  title: string;
  short: string;
  description: string;
  probes: string[];
  /** Panels to show (defaults to probes). */
  panels?: string[];
  rules: string[];
  explainer: string[];
}

export const TOOLS: ToolDef[] = [
  {
    slug: 'ip',
    title: 'IP address & reputation',
    short: 'Your public IP, location, ISP and whether it looks like a VPN, proxy, datacenter or Tor.',
    description: 'Check your public IP address, geolocation, ISP/ASN and whether it is flagged as a VPN, proxy, datacenter or Tor exit node.',
    probes: ['collector', 'navigator'],
    panels: ['collector'],
    rules: ['net.datacenter', 'net.vpn', 'net.tor', 'net.proxyHeaders'],
    explainer: [
      'Every website sees the IP address your connection comes from. Anti-fraud systems look up who owns it: home ISPs and mobile carriers look normal, while cloud providers, VPN networks and Tor exits get extra scrutiny.',
      'We combine an offline geolocation database with curated lists of hosting and VPN networks and the live Tor exit list.',
    ],
  },
  {
    slug: 'webrtc',
    title: 'WebRTC leak test',
    short: 'Find out whether WebRTC reveals your real IP behind a VPN or proxy.',
    description: 'Test whether WebRTC leaks your real public or local IP address while using a VPN or proxy.',
    probes: ['webrtc', 'collector'],
    panels: ['webrtc', 'collector'],
    rules: ['net.webrtcLeak', 'net.webrtcLocal'],
    explainer: [
      'WebRTC lets browsers make peer-to-peer connections for video calls. To do that it asks STUN servers for your public address, often outside your proxy, so any page can read it without permission.',
      'If the address WebRTC discovers differs from the IP your HTTP traffic arrives from, your real IP is leaking.',
    ],
  },
  {
    slug: 'dns-leak',
    title: 'DNS leak test',
    short: 'See which DNS resolvers handle your lookups and whether they bypass your VPN.',
    description: 'Discover which DNS resolvers your browser uses and whether DNS requests leak outside your VPN tunnel.',
    probes: ['dnsLeak', 'collector'],
    panels: ['dnsLeak', 'collector'],
    rules: ['net.dnsLeak'],
    explainer: [
      'We make your browser look up several random hostnames under a domain whose DNS server we operate. That server records which resolvers asked, revealing the real path your DNS queries take.',
      'If those resolvers belong to your ISP or sit in a different country than your VPN exit, your browsing destinations are visible outside the tunnel.',
    ],
  },
  {
    slug: 'tls',
    title: 'TLS & HTTP/2 fingerprint (JA3 / JA4)',
    short: 'The JA3/JA4 and Akamai HTTP/2 fingerprints of your actual connection.',
    description: 'See your TLS ClientHello fingerprint (JA3, JA3n, JA4) and Akamai HTTP/2 fingerprint, and whether they match your browser.',
    probes: ['collector', 'navigator'],
    panels: ['collector'],
    rules: ['cons.tls', 'cons.http2'],
    explainer: [
      'Before any HTTP is sent, your browser opens TLS with a ClientHello that lists ciphers, extensions and curves in an order specific to its TLS library. JA4 turns that into a stable fingerprint; Chrome, Firefox and Safari each have their own.',
      'HTTP/2 adds another layer: SETTINGS values, window sizes and pseudo-header order. Bots that fake a browser User-Agent but use Python, Go or curl underneath are caught immediately.',
    ],
  },
  {
    slug: 'http-headers',
    title: 'HTTP headers',
    short: 'The exact headers your browser sends, in order, and whether they match JavaScript.',
    description: 'View the HTTP request headers your browser sends, their order, and whether they agree with JavaScript values.',
    probes: ['collector', 'navigator'],
    panels: ['headers', 'collector'],
    rules: ['net.uaHeader', 'net.acceptLanguage', 'net.proxyHeaders'],
    explainer: [
      'Headers like User-Agent and Accept-Language are sent with every request. Extensions that spoof values in JavaScript often forget to change the headers, or the other way round.',
      'Header order is itself a fingerprint: each browser engine sends them in a characteristic sequence.',
    ],
  },
  {
    slug: 'canvas',
    title: 'Canvas fingerprint',
    short: 'Your canvas hash, and whether noise injection is active.',
    description: 'Generate your HTML5 canvas fingerprint and detect canvas noise injection by anti-fingerprinting tools.',
    probes: ['canvas', 'lies'],
    rules: ['tamp.canvas', 'tamp.lies'],
    explainer: [
      'Drawing the same text and shapes produces slightly different pixels depending on GPU, driver, OS font rendering and anti-aliasing. Hashing the result yields a stable identifier.',
      'We render twice and check a solid-colour block: if pixels change between renders, a tool is adding random noise. That defeats tracking, but it is detectable.',
    ],
  },
  {
    slug: 'webgl',
    title: 'WebGL & GPU',
    short: 'Your GPU vendor and renderer, capabilities, and whether they fit your OS.',
    description: 'See your WebGL and WebGPU graphics fingerprint, including unmasked GPU vendor/renderer, and check it against your OS.',
    probes: ['webgl', 'webgpu', 'navigator', 'worker'],
    panels: ['webgl', 'webgpu', 'worker'],
    rules: ['cons.gpu', 'cons.webgpu', 'tamp.webglMasked', 'bot.software', 'cons.worker'],
    explainer: [
      'WebGL exposes your graphics card model and driver, plus dozens of limits that differ between GPUs. Spoofing it convincingly is hard: the GPU must exist on the claimed OS, match WebGPU, and be the same inside Web Workers.',
    ],
  },
  {
    slug: 'audio',
    title: 'Audio fingerprint',
    short: 'Your AudioContext fingerprint and noise detection.',
    description: 'Compute your AudioContext fingerprint and detect audio fingerprint randomisation.',
    probes: ['audio'],
    rules: ['tamp.audio'],
    explainer: [
      'An oscillator passed through a compressor is rendered offline; the exact floating-point output depends on your CPU, OS and browser audio stack. No sound is played.',
    ],
  },
  {
    slug: 'fonts',
    title: 'Font fingerprint',
    short: 'Which fonts are installed, and which OS they point to.',
    description: 'Detect installed system fonts and check whether they match the operating system your browser claims.',
    probes: ['fonts', 'navigator'],
    panels: ['fonts'],
    rules: ['cons.fonts'],
    explainer: [
      'Each OS ships its own system fonts (Segoe UI on Windows, Helvetica Neue on macOS, DejaVu on Linux). Measuring text in each candidate font reveals which are installed, and therefore your real OS, even if the User-Agent says otherwise.',
    ],
  },
  {
    slug: 'bot-detection',
    title: 'Bot & automation detection',
    short: 'Checks for Selenium, Puppeteer, Playwright, headless and CDP.',
    description: 'Test whether your browser is detectable as automated: WebDriver, headless Chrome, CDP, Selenium, Puppeteer and Playwright artifacts.',
    probes: ['automation', 'navigator', 'webgl', 'lies', 'worker', 'clientHints'],
    panels: ['automation', 'lies', 'worker'],
    rules: ['bot.webdriver', 'bot.headless', 'bot.globals', 'bot.cdp', 'bot.software', 'bot.plugins', 'bot.permissions', 'bot.window', 'tamp.lies', 'cons.worker', 'cons.uaVersion'],
    explainer: [
      'Bot-detection vendors look for traces automation frameworks leave behind: the webdriver flag, injected globals, headless-only quirks, an active DevTools Protocol session, and inconsistencies introduced by stealth plugins.',
      'Use this page to verify your scraper or test harness, or to confirm your everyday browser is not misclassified.',
    ],
  },
  {
    slug: 'client-hints',
    title: 'User-Agent & Client Hints',
    short: 'Your UA string versus Chromium Client Hints.',
    description: 'Inspect your User-Agent string and User-Agent Client Hints and check that they agree.',
    probes: ['clientHints', 'navigator', 'automation'],
    panels: ['clientHints', 'navigator'],
    rules: ['cons.uaClientHints', 'cons.uaVersion', 'cons.uaPlatform', 'cons.engine'],
    explainer: [
      'Chromium browsers now report brand, version, platform and architecture through navigator.userAgentData and Sec-CH-UA headers. Changing only the classic User-Agent string leaves an obvious mismatch.',
    ],
  },
  {
    slug: 'timezone',
    title: 'Time zone & locale',
    short: 'Your time zone and language, compared with your IP location.',
    description: 'Compare your browser time zone and language with your IP geolocation to find VPN giveaways.',
    probes: ['intl', 'collector', 'navigator'],
    panels: ['intl', 'collector'],
    rules: ['loc.timezone', 'tamp.timezoneOffset', 'loc.language', 'loc.localeRegion', 'net.acceptLanguage'],
    explainer: [
      'A VPN changes your IP but not your system clock. A browser in Europe/Berlin connecting from a New York IP is the single most common proxy giveaway.',
    ],
  },
];

export const TOOLS_BY_SLUG = Object.fromEntries(TOOLS.map((t) => [t.slug, t]));
