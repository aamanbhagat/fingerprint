'use client';

import type { ScanResults } from '@prism/probes';

export interface HistoryEntry {
  key: string; // "local:<timestamp>"
  at: number;
  score: number;
  verdict: string;
  results: ScanResults;
  sharedId?: string;
}

const KEY = 'prism:history';
const TOKENS = 'prism:deleteTokens';
const MAX = 10;

export function loadHistory(): HistoryEntry[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function addHistory(entry: Omit<HistoryEntry, 'key'>): HistoryEntry {
  const full = { ...entry, key: `local:${entry.at}` };
  const list = [full, ...loadHistory()].slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Quota exceeded: keep fewer entries.
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 3)));
  }
  return full;
}

export function updateHistory(key: string, patch: Partial<HistoryEntry>) {
  const list = loadHistory().map((e) => (e.key === key ? { ...e, ...patch } : e));
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function clearHistory() {
  localStorage.removeItem(KEY);
}

export function saveDeleteToken(id: string, token: string) {
  const all = JSON.parse(localStorage.getItem(TOKENS) ?? '{}');
  all[id] = token;
  localStorage.setItem(TOKENS, JSON.stringify(all));
}

export function getDeleteToken(id: string): string | undefined {
  try {
    return JSON.parse(localStorage.getItem(TOKENS) ?? '{}')[id];
  } catch {
    return undefined;
  }
}
