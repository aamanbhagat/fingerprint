import countryLanguages from './countryLanguages.json';
import tlsFamilies from './tlsFamilies.json';

export type StackFamily = 'chromium' | 'firefox' | 'safari' | string;

const COUNTRY_LANGS = countryLanguages as unknown as Record<string, string[]>;

export function languagesForCountry(cc: string | undefined): string[] | undefined {
  if (!cc) return undefined;
  return COUNTRY_LANGS[cc.toUpperCase()];
}

export function tlsFamilyFromJa4(ja4: string | undefined): StackFamily | undefined {
  if (!ja4) return undefined;
  const cipherHash = ja4.split('_')[1];
  return (tlsFamilies.cipherHashes as Record<string, string>)[cipherHash];
}

export function h2FamilyFromPseudo(order: string[] | undefined): StackFamily | undefined {
  if (!order?.length) return undefined;
  const key = order.map((h) => h.replace(/^:/, '')[0]).join(',');
  return (tlsFamilies.pseudoHeaderOrder as Record<string, string>)[key];
}
