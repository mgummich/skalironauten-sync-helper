import { MOOD_SCALES, MOOD_SCALE_ENTRIES, LEGACY_MOOD_IDS } from './moodManifest';
import { allBlobEntries, deleteBlob, putBlob } from './moodBlobs';
import {
  clearReferencesToImageId,
  migrateLegacyMoodIds,
  readCustomMoodMeta,
  readMoodEntries,
  writeCustomMoodMeta
} from '../data/storage';

export interface MoodImage {
  id: string;
  title: string;
  category?: string;
  sourceUrl?: string;
  builtIn: boolean;
  width?: number;
  height?: number;
  addedAt?: number;
}

export interface MoodUsage {
  iso: string;
  value: number;
}

const readCustom = () => readCustomMoodMeta<MoodImage>();

const writeCustom = (images: MoodImage[]): boolean => {
  const ok = writeCustomMoodMeta(images);
  if (ok) {
    sorted = null;
    byId = null;
  }
  return ok;
};

// id -> object URL for uploaded images, hydrated by initMoodLibrary().
const customUrls = new Map<string, string>();

const BUILT_INS: MoodImage[] = MOOD_SCALE_ENTRIES.map(({ id, title, category, width, height }) => ({
  id,
  title,
  category,
  width,
  height,
  builtIn: true
}));

/**
 * Hydrates uploaded blobs into object URLs and drops orphans (blobs whose metadata is
 * gone, e.g. after clearing localStorage only). Skips IndexedDB on the critical startup
 * path when no custom image metadata exists.
 */
export async function initMoodLibrary(): Promise<void> {
  migrateLegacyMoodIds(LEGACY_MOOD_IDS);
  const custom = readCustom();
  if (custom.length === 0) return;

  const expectedIds = new Set(custom.map((c) => c.id));
  try {
    const entries = await allBlobEntries();
    for (const [id, blob] of entries) {
      if (expectedIds.has(id)) {
        const prev = customUrls.get(id);
        if (prev) URL.revokeObjectURL(prev);
        customUrls.set(id, URL.createObjectURL(blob));
      } else {
        void deleteBlob(id).catch(() => {});
      }
    }
  } catch (e) {
    // Without the blobs we can't distinguish orphans from valid uploads: keep metadata untouched.
    console.error('mood image store unavailable', e);
    return;
  }
  const usable = custom.filter((c) => customUrls.has(c.id));
  if (usable.length !== custom.length) writeCustom(usable);
}

// writeCustom() invalidates the cached library.
let sorted: MoodImage[] | null = null;
let byId: Map<string, MoodImage> | null = null;

export function getMoodImages(): MoodImage[] {
  if (!sorted) {
    sorted = [...BUILT_INS, ...readCustom()].sort((a, b) => a.title.localeCompare(b.title, 'de'));
    byId = new Map(sorted.map((i) => [i.id, i]));
  }
  return sorted;
}

export const getMoodImage = (id: string): MoodImage | undefined => {
  getMoodImages();
  return byId!.get(id);
};

export function getMoodImageUrl(id: string): string {
  return MOOD_SCALES[id] ?? customUrls.get(id) ?? '';
}

export const isKnownMoodImage = (id: string): boolean => getMoodImageUrl(id) !== '';

/** Usage is derived from saved moods, newest first. */
export function getMoodUsage(): Map<string, MoodUsage[]> {
  const usage = new Map<string, MoodUsage[]>();
  for (const { iso, mood } of readMoodEntries()) {
    const list = usage.get(mood.imageId);
    if (list) list.push({ iso, value: mood.value });
    else usage.set(mood.imageId, [{ iso, value: mood.value }]);
  }
  usage.forEach((list) => list.sort((a, b) => b.iso.localeCompare(a.iso)));
  return usage;
}

export async function addMoodImage(
  file: Blob,
  meta: { title: string; sourceUrl?: string; width: number; height: number }
): Promise<MoodImage> {
  const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await putBlob(id, file);
  const url = URL.createObjectURL(file);
  const image: MoodImage = { id, builtIn: false, addedAt: Date.now(), ...meta };
  if (!writeCustom([...readCustom(), image])) {
    URL.revokeObjectURL(url);
    void deleteBlob(id).catch(() => {});
    throw new Error('localStorage write failed for moodImages');
  }
  customUrls.set(id, url);
  return image;
}

/** Deletes a user-uploaded mood image, freeing its IndexedDB blob and object URL. */
export async function removeMoodImage(id: string): Promise<void> {
  const existing = getMoodImage(id);
  if (!existing || existing.builtIn) return;
  const url = customUrls.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    customUrls.delete(id);
  }
  writeCustom(readCustom().filter((c) => c.id !== id));
  clearReferencesToImageId(id);
  await deleteBlob(id).catch(() => {});
}
