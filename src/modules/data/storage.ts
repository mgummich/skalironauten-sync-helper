// Single source of truth for all browser storage keys and contracts:
//   mood:{YYYY-MM-DD}     -> { value 1-9, imageId, savedAt }
//   moodPick:{YYYY-MM-DD} -> image id chosen from the gallery for that day
//   moodDraw:{YYYY-MM-DD} -> image id drawn at random for that day
//   moodImages            -> metadata of uploaded images (blobs live in IndexedDB)
//   moodRecent            -> the last 5 drawn image ids, newest last
//   ui                    -> { lastRoute, calendarMonth, filters }
import type { Filters } from './dataLoader';

export const store: Storage = localStorage;

export const STORAGE_KEYS = {
  mood: (iso: string) => `mood:${iso}`,
  moodPick: (iso: string) => `moodPick:${iso}`,
  moodDraw: (iso: string) => `moodDraw:${iso}`,
  moodImages: 'moodImages',
  moodRecent: 'moodRecent',
  ui: 'ui'
} as const;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function readObject(key: string): Record<string, unknown> | null {
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** A stored JSON array, or [] when missing or malformed. */
export function readList<T>(key: string): T[] {
  try {
    const parsed: unknown = JSON.parse(store.getItem(key) || '[]');
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function writeItem(key: string, value: string): boolean {
  try {
    store.setItem(key, value);
    return true;
  } catch (e) {
    console.error(`storage write failed for ${key}`, e);
    return false;
  }
}

export function writeJson(key: string, value: unknown): boolean {
  return writeItem(key, JSON.stringify(value));
}

export function removeItem(key: string): void {
  try {
    store.removeItem(key);
  } catch {
    /* ignore restricted storage errors */
  }
}

export interface Mood {
  value: number;
  imageId: string;
  savedAt: number;
}

export function getMood(iso: string): Mood | null {
  const obj = readObject(STORAGE_KEYS.mood(iso));
  if (!obj) return null;
  if (typeof obj.value !== 'number' || typeof obj.imageId !== 'string' || !obj.imageId) return null;
  return {
    value: obj.value,
    imageId: obj.imageId,
    savedAt: typeof obj.savedAt === 'number' ? obj.savedAt : 0
  };
}

export const saveMood = (iso: string, mood: Mood): void => {
  writeJson(STORAGE_KEYS.mood(iso), mood);
};

/** Every saved mood, in no particular order — the source for image usage counts. */
export function readMoodEntries(): { iso: string; mood: Mood }[] {
  const entries: { iso: string; mood: Mood }[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key?.startsWith('mood:')) continue;
    const iso = key.slice('mood:'.length);
    const mood = getMood(iso);
    if (mood) entries.push({ iso, mood });
  }
  return entries;
}

// Pending pick / draw / recent helpers for moodManager:
export const getStoredMoodPick = (iso: string): string | null => store.getItem(STORAGE_KEYS.moodPick(iso));
export const setStoredMoodPick = (iso: string, imageId: string): boolean => writeItem(STORAGE_KEYS.moodPick(iso), imageId);
export const removeStoredMoodPick = (iso: string): void => removeItem(STORAGE_KEYS.moodPick(iso));

export const getStoredMoodDraw = (iso: string): string | null => store.getItem(STORAGE_KEYS.moodDraw(iso));
export const setStoredMoodDraw = (iso: string, imageId: string): boolean => writeItem(STORAGE_KEYS.moodDraw(iso), imageId);
export const removeStoredMoodDraw = (iso: string): void => removeItem(STORAGE_KEYS.moodDraw(iso));

export const getRecentMoodIds = (): string[] => readList<string>(STORAGE_KEYS.moodRecent);
export const setRecentMoodIds = (ids: string[]): boolean => writeJson(STORAGE_KEYS.moodRecent, ids);

export const readCustomMoodMeta = <T>(): T[] => readList<T>(STORAGE_KEYS.moodImages);
export const writeCustomMoodMeta = <T>(items: T[]): boolean => writeJson(STORAGE_KEYS.moodImages, items);

/** Removes any pending pick/draw entries pointing to a deleted custom image id. */
export function clearReferencesToImageId(imageId: string): void {
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i);
    if (!key) continue;
    if ((key.startsWith('moodPick:') || key.startsWith('moodDraw:')) && store.getItem(key) === imageId) {
      removeItem(key);
    }
  }
  const recent = getRecentMoodIds();
  if (recent.includes(imageId)) {
    setRecentMoodIds(recent.filter((id) => id !== imageId));
  }
}

/** One-time migration for stored ids that still use pre-rename filenames. */
export function migrateLegacyMoodIds(legacyMap: Record<string, string>): void {
  const fix = (id: string | null | undefined) => (id && legacyMap[id]) || null;
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i);
    if (!key) continue;
    if (key.startsWith('moodPick:') || key.startsWith('moodDraw:')) {
      const next = fix(store.getItem(key));
      if (next) writeItem(key, next);
    } else if (key.startsWith('mood:')) {
      const obj = readObject(key);
      const next = fix(typeof obj?.imageId === 'string' ? obj.imageId : null);
      if (obj && next) writeJson(key, { ...obj, imageId: next });
    }
  }
  const recent = getRecentMoodIds();
  if (recent.some((id) => Boolean(legacyMap[id]))) {
    setRecentMoodIds(recent.map((id) => legacyMap[id] ?? id));
  }
}

export interface UiState {
  lastRoute: 'daily' | 'calendar' | 'moods';
  calendarMonth: string; // YYYY-MM
  filters: Filters;
}

const VALID_ROUTES = new Set<UiState['lastRoute']>(['daily', 'calendar', 'moods']);

const DEFAULT_UI: UiState = {
  lastRoute: 'daily',
  calendarMonth: '',
  filters: { q: '', category: '', region: '' }
};

export function getUi(): UiState {
  const obj = readObject(STORAGE_KEYS.ui);
  if (!obj) return { ...DEFAULT_UI, filters: { ...DEFAULT_UI.filters } };
  const rawFilters = isRecord(obj.filters) ? obj.filters : {};
  const lastRoute =
    typeof obj.lastRoute === 'string' && VALID_ROUTES.has(obj.lastRoute as UiState['lastRoute'])
      ? (obj.lastRoute as UiState['lastRoute'])
      : DEFAULT_UI.lastRoute;
  return {
    lastRoute,
    calendarMonth: typeof obj.calendarMonth === 'string' ? obj.calendarMonth : DEFAULT_UI.calendarMonth,
    filters: {
      q: typeof rawFilters.q === 'string' ? rawFilters.q : '',
      category: typeof rawFilters.category === 'string' ? rawFilters.category : '',
      region: typeof rawFilters.region === 'string' ? rawFilters.region : ''
    }
  };
}

export const patchUi = (patch: Partial<UiState>): void => {
  writeJson(STORAGE_KEYS.ui, { ...getUi(), ...patch });
};
