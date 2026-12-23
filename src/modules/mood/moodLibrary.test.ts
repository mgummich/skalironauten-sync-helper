import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory localStorage, installed before storage.ts reads the global.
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

vi.mock('./moodBlobs', () => ({
  allBlobKeys: vi.fn(() => Promise.reject(new Error('Connection to Indexed Database server lost'))),
  allBlobs: vi.fn(() => Promise.reject(new Error('Connection to Indexed Database server lost'))),
  deleteBlob: vi.fn(() => Promise.resolve()),
  putBlob: vi.fn(() => Promise.resolve())
}));

const { initMoodLibrary } = await import('./moodLibrary');
const { getPendingDraw, peekPendingDraw } = await import('./moodManager');
const { deleteBlob } = await import('./moodBlobs');

beforeEach(() => mem.clear());

describe('initMoodLibrary', () => {
  it('keeps uploaded image metadata when IndexedDB fails', async () => {
    const custom = JSON.stringify([{ id: 'custom-1', title: 'Eigenes', builtIn: false }]);
    mem.setItem('moodImages', custom);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await initMoodLibrary();

    expect(mem.getItem('moodImages')).toBe(custom);
    expect(deleteBlob).not.toHaveBeenCalled();
  });
});

describe('pending draw', () => {
  it('peeking draws nothing; the first real draw is kept for the day', () => {
    expect(peekPendingDraw('2026-12-24')).toBeNull();
    expect(mem.length).toBe(0);

    const id = getPendingDraw('2026-12-24');
    expect(peekPendingDraw('2026-12-24')).toBe(id);
    expect(getPendingDraw('2026-12-24')).toBe(id);
  });
});
