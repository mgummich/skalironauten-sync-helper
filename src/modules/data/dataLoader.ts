import rawData from '../../../aktionstage.json';
import { addDays } from './dateUtils';
import { normalizeRegion } from './normalizeRegion';

export interface ActionDay {
  name: string;
  category: string;
  region: string;
  month: number; // 1-12
  day: number; // 1-31
  beschreibung: string;
  quelle: string;
}

interface IndexedActionDay {
  day: ActionDay;
  searchText: string;
}

const monthDayIndex = new Map<string, IndexedActionDay[]>();
const monthDayPlain = new Map<string, ActionDay[]>();
const categorySet = new Set<string>();
const regionSet = new Set<string>();

for (const item of rawData) {
  // Regions in aktionstage.json are pre-normalized; normalizeRegion() is a fast O(1) guard if clean.
  const region = item.region.includes('\u00a0') ? normalizeRegion(item.region) : item.region;
  const entry: ActionDay = region === item.region ? item : { ...item, region };
  const indexed: IndexedActionDay = {
    day: entry,
    searchText: `${entry.name}\n${entry.beschreibung}`.toLowerCase()
  };

  const key = `${entry.month}-${entry.day}`;
  const bucket = monthDayIndex.get(key);
  if (bucket) {
    bucket.push(indexed);
    monthDayPlain.get(key)!.push(entry);
  } else {
    monthDayIndex.set(key, [indexed]);
    monthDayPlain.set(key, [entry]);
  }
  categorySet.add(entry.category);
  regionSet.add(entry.region);
}

export interface Filters {
  q: string;
  category: string; // '' = all
  region: string; // '' = all
}

export function hasActiveFilters(filters: Filters): boolean {
  return Boolean(filters.q.trim() || filters.category || filters.region);
}

export function matchesFilters(item: ActionDay, filters: Filters, needle = filters.q.trim().toLowerCase()): boolean {
  if (filters.category && item.category !== filters.category) return false;
  if (filters.region && item.region !== filters.region) return false;
  if (needle && !item.name.toLowerCase().includes(needle) && !item.beschreibung.toLowerCase().includes(needle)) return false;
  return true;
}

export function getActionDaysForDate(date: Date): ActionDay[] {
  return monthDayPlain.get(`${date.getMonth() + 1}-${date.getDate()}`) || [];
}

export function entriesForDate(date: Date, filters: Filters): ActionDay[] {
  const key = `${date.getMonth() + 1}-${date.getDate()}`;
  if (!filters.category && !filters.region && !filters.q.trim()) {
    return monthDayPlain.get(key) || [];
  }
  const bucket = monthDayIndex.get(key);
  if (!bucket) return [];
  const q = filters.q.trim().toLowerCase();
  const out: ActionDay[] = [];
  for (const { day, searchText } of bucket) {
    if (filters.category && day.category !== filters.category) continue;
    if (filters.region && day.region !== filters.region) continue;
    if (q && !searchText.includes(q)) continue;
    out.push(day);
  }
  return out;
}

/** Next date (after `date`) that has at least one entry, within a year. */
export function nextDateWithEntries(date: Date): Date | null {
  for (let i = 1; i <= 366; i++) {
    const d = addDays(date, i);
    if (getActionDaysForDate(d).length > 0) return d;
  }
  return null;
}

export const CATEGORIES: string[] = [...categorySet].sort();
export const REGIONS: string[] = [...regionSet].sort((a, b) => a.localeCompare(b, 'de'));

const SHORT_CATEGORY: Record<string, string> = {
  'Kultur & Gesellschaft': 'Kultur',
  'Fun & Kuriose Tage': 'Kurioses',
  'Tiere & Natur': 'Natur'
};

export function shortCategory(category: string): string {
  return SHORT_CATEGORY[category] ?? category;
}
