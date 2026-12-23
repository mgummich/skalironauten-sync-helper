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
  allBlobEntries: vi.fn(() => Promise.reject(new Error('Connection to Indexed Database server lost'))),
  deleteBlob: vi.fn(() => Promise.resolve()),
  putBlob: vi.fn(() => Promise.resolve())
}));

const { initMoodLibrary, addMoodImage, removeMoodImage, getMoodImage } = await import('./moodLibrary');
const { getPendingDraw, peekPendingDraw, rerollDraw, setMoodPick, getMoodPick, clearPendingDraw } = await import('./moodManager');
const { allBlobEntries, deleteBlob } = await import('./moodBlobs');

beforeEach(() => {
  mem.clear();
  vi.clearAllMocks();
});

describe('initMoodLibrary', () => {
  it('skips opening IndexedDB on cold start when no custom image metadata exists', async () => {
    await initMoodLibrary();
    expect(allBlobEntries).not.toHaveBeenCalled();
  });

  it('keeps uploaded image metadata when IndexedDB fails', async () => {
    const custom = JSON.stringify([{ id: 'custom-1', title: 'Eigenes', builtIn: false }]);
    mem.setItem('moodImages', custom);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await initMoodLibrary();

    expect(mem.getItem('moodImages')).toBe(custom);
    expect(deleteBlob).not.toHaveBeenCalled();
  });

  it('adds and removes a custom uploaded image cleanly', async () => {
    const blob = new Blob(['test'], { type: 'image/png' });
    const created = await addMoodImage(blob, { title: 'Testbild', width: 600, height: 600 });
    expect(getMoodImage(created.id)?.title).toBe('Testbild');
    setMoodPick('2026-12-24', created.id);

    await removeMoodImage(created.id);
    expect(getMoodImage(created.id)).toBeUndefined();
    expect(getMoodPick('2026-12-24')).toBeNull();
    expect(deleteBlob).toHaveBeenCalledWith(created.id);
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

  it('reroll clears gallery pick and replaces the draw; clearPendingDraw removes both', () => {
    setMoodPick('2026-12-25', 'mood-001');
    expect(getMoodPick('2026-12-25')).toBe('mood-001');
    expect(getPendingDraw('2026-12-25')).toBe('mood-001');

    const next = rerollDraw('2026-12-25');
    expect(getMoodPick('2026-12-25')).toBeNull();
    expect(peekPendingDraw('2026-12-25')).toBe(next);

    clearPendingDraw('2026-12-25');
    expect(peekPendingDraw('2026-12-25')).toBeNull();
  });
});
