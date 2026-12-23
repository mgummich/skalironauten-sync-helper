import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = vi.hoisted(() => {
  const m = new Map<string, string>();
  const s = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    }
  };
  Object.defineProperty(globalThis, 'localStorage', { value: s, configurable: true, writable: true });
  return s;
});

const { getMood, saveMood, readMoodEntries, getUi, patchUi, readList } = await import('./storage');

beforeEach(() => mem.clear());

describe('storage', () => {
  it('ignores malformed or primitive mood entries', () => {
    mem.setItem('mood:2026-01-01', 'null');
    mem.setItem('mood:2026-01-02', '123');
    mem.setItem('mood:2026-01-03', '{"value":5}');
    mem.setItem('mood:2026-01-04', '{bad json');

    expect(getMood('2026-01-01')).toBeNull();
    expect(getMood('2026-01-02')).toBeNull();
    expect(getMood('2026-01-03')).toBeNull();
    expect(getMood('2026-01-04')).toBeNull();
    expect(readMoodEntries()).toEqual([]);
  });

  it('saves and reads valid moods', () => {
    saveMood('2026-05-04', { value: 7, imageId: 'mood-001', savedAt: 1000 });
    expect(getMood('2026-05-04')).toEqual({ value: 7, imageId: 'mood-001', savedAt: 1000 });
    expect(readMoodEntries()).toHaveLength(1);
  });

  it('falls back safely when ui state is partial or corrupted', () => {
    mem.setItem('ui', JSON.stringify({ lastRoute: 'unknown', filters: null, calendarMonth: 42 }));
    expect(getUi()).toEqual({
      lastRoute: 'daily',
      calendarMonth: '',
      filters: { q: '', category: '', region: '' }
    });

    patchUi({ lastRoute: 'calendar', calendarMonth: '2026-09' });
    expect(getUi()).toEqual({
      lastRoute: 'calendar',
      calendarMonth: '2026-09',
      filters: { q: '', category: '', region: '' }
    });
  });

  it('returns [] for non-array readList values', () => {
    mem.setItem('moodRecent', '{"a":1}');
    expect(readList('moodRecent')).toEqual([]);
  });
});
