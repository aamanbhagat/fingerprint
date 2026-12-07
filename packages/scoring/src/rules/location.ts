import { tzOffsetMinutes } from '@prism/probes';
import { languagesForCountry } from '../knowledge';
import { defineRules, fail, pass, primaryLang, skip, warn } from './helpers';

const fmtOffset = (min: number) => {
  const sign = min <= 0 ? '+' : '-';
  const a = Math.abs(min);
  return `UTC${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
};

export const locationRules = defineRules([
  {
    id: 'loc.timezone',
    category: 'location',
    severity: 'high',
    weight: 15,
    title: 'Time zone does not match IP location',
    why: 'Your system clock is set to a different time zone than where your IP address is located. This is the most common giveaway of a VPN or proxy.',
    fix: 'Set your OS time zone to match the exit location, or use an antidetect profile that derives the time zone from the proxy IP.',
    probes: ['intl', 'collector'],
    evaluate(ctx) {
      const intl = ctx.get('intl');
      const ipInfo = ctx.get('collector')?.ip;
      const ipTz = ipInfo?.timeZone;
      if (!intl) return skip();
      if (!ipTz) return skip('IP time zone unknown');
      if (intl.timeZone === ipTz) return pass(`${intl.timeZone} on both`);
      const a = tzOffsetMinutes(intl.timeZone, ctx.now);
      const b = tzOffsetMinutes(ipTz, ctx.now);
      if (a !== undefined && a === b) return pass(`${intl.timeZone} ≈ ${ipTz} (same offset)`);
      // An estimated IP time zone can be off by one zone near borders: only warn for a 1-hour gap.
      if (ipInfo?.timeZoneEstimated && a !== undefined && b !== undefined && Math.abs(a - b) <= 60)
        return warn(`Browser: ${intl.timeZone}, IP: ~${ipTz} (estimated from location, 1 hour apart)`, { browser: intl.timeZone, ip: ipTz, estimated: true });
      return fail(
        `Browser: ${intl.timeZone} (${a !== undefined ? fmtOffset(a) : '?'}), IP: ${ipTz} (${b !== undefined ? fmtOffset(b) : '?'})`,
        { browser: intl.timeZone, ip: ipTz },
      );
    },
  },
  {
    id: 'loc.language',
    category: 'location',
    severity: 'low',
    weight: 5,
    title: 'Language unusual for IP country',
    why: 'The browser language is rarely used in the country your IP address points to. On its own this is weak evidence (travellers and expats exist), but it adds up with other signals.',
    fix: 'If you are masking your location, give the profile a language that is common in the exit country.',
    probes: ['navigator', 'collector'],
    evaluate(ctx) {
      const n = ctx.get('navigator');
      const cc = ctx.get('collector')?.ip?.countryCode;
      if (!n || !cc) return skip();
      const lang = primaryLang(n.languages[0] ?? n.language);
      const expected = languagesForCountry(cc);
      if (!lang || !expected) return skip('No language data for this country');
      if (lang === 'en' || expected.includes(lang)) return pass(`"${lang}" is plausible in ${cc}`);
      return warn(`"${lang}" is uncommon in ${cc} (expected ${expected.join(', ')})`, { language: lang, country: cc });
    },
  },
  {
    id: 'loc.localeRegion',
    category: 'location',
    severity: 'low',
    weight: 3,
    title: 'Locale region differs from IP country',
    why: 'Your locale (for example en-GB) names a region different from your IP country. Most people abroad keep their home locale, so this weighs very little.',
    fix: 'Optional: align the locale region with the exit country.',
    probes: ['navigator', 'collector'],
    evaluate(ctx) {
      const n = ctx.get('navigator');
      const cc = ctx.get('collector')?.ip?.countryCode;
      if (!n || !cc) return skip();
      const region = (n.languages[0] ?? n.language).split('-')[1]?.toUpperCase();
      if (!region || region.length !== 2) return skip('Locale has no region');
      return region === cc ? pass(`Region ${region} matches`) : warn(`Locale region ${region}, IP country ${cc}`);
    },
  },
]);
