import { describe, expect, it } from 'vitest';
import rawData from '../../../aktionstage.json';
import { entriesForDate, getActionDaysForDate, nextDateWithEntries, CATEGORIES, REGIONS } from './dataLoader';

describe('aktionstage data integrity', () => {
  it('contains valid dates, http(s) sources, and no raw HTML entities or wikitext comments', () => {
    const maxDays = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    for (const item of rawData) {
      expect(item.month).toBeGreaterThanOrEqual(1);
      expect(item.month).toBeLessThanOrEqual(12);
      expect(item.day).toBeGreaterThanOrEqual(1);
      expect(item.day).toBeLessThanOrEqual(maxDays[item.month]);
      expect(item.quelle).toMatch(/^https?:\/\//);
      expect(item.name + ' ' + item.beschreibung).not.toMatch(/&(?:#x[0-9a-f]+|#\d+|[a-z]+);/i);
      expect(item.beschreibung).not.toContain('<!--');
      expect(item.region).not.toContain('\u00a0');
    }
  });

  it('filters entries by search query, category, and region', () => {
    const date = new Date(2026, 4, 2); // May 2
    const all = getActionDaysForDate(date);
    expect(all.length).toBeGreaterThan(0);
    const filtered = entriesForDate(date, { q: 'Remembrance', category: '', region: '' });
    expect(filtered.some((e) => e.name === 'Remembrance & Resistance Tag')).toBe(true);
    expect(CATEGORIES.length).toBeGreaterThan(0);
    expect(REGIONS.length).toBeGreaterThan(0);
    expect(nextDateWithEntries(date)).not.toBeNull();
  });
});
