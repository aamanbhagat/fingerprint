import type { Probe } from '../types';
import { attempt } from '../util';

export interface IntlData {
  timeZone: string;
  locale: string;
  calendar: string;
  numberingSystem: string;
  hourCycle?: string;
  /** Date.getTimezoneOffset() in minutes (positive = behind UTC). */
  dateOffset: number;
  /** Offset computed from the Intl time zone; disagreement means spoofing. */
  intlOffset?: number;
  dateString: string;
  numberFormat: string;
  relativeTimeLocale?: string;
  collatorLocale?: string;
}

/** Offset (minutes, getTimezoneOffset sign convention) of `tz` at `date`. */
export function tzOffsetMinutes(tz: string, date = new Date()): number | undefined {
  return attempt(() => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(date);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUTC = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    const actual = Math.floor(date.getTime() / 1000) * 1000;
    return Math.round((actual - asUTC) / 60000);
  });
}

export const intlProbe: Probe<IntlData> = {
  id: 'intl',
  title: 'Time zone & locale',
  async collect() {
    const ro = Intl.DateTimeFormat().resolvedOptions();
    const tz = ro.timeZone;
    const now = new Date();
    return {
      timeZone: tz,
      locale: ro.locale,
      calendar: ro.calendar,
      numberingSystem: ro.numberingSystem,
      hourCycle: attempt(() => new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle),
      dateOffset: now.getTimezoneOffset(),
      intlOffset: tzOffsetMinutes(tz, now),
      dateString: now.toString(),
      numberFormat: new Intl.NumberFormat().format(1234567.891),
      relativeTimeLocale: attempt(() => new Intl.RelativeTimeFormat().resolvedOptions().locale),
      collatorLocale: attempt(() => new Intl.Collator().resolvedOptions().locale),
    };
  },
};
