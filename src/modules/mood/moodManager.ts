import { getMoodImages, getMoodUsage, isKnownMoodImage } from './moodLibrary';
import {
  getRecentMoodIds,
  getStoredMoodDraw,
  getStoredMoodPick,
  removeStoredMoodDraw,
  removeStoredMoodPick,
  setRecentMoodIds,
  setStoredMoodDraw,
  setStoredMoodPick
} from '../data/storage';

/** Random image id: prefers never-used images, and always avoids the last 5 drawn. */
export function drawMoodImage(): string {
  const recent = getRecentMoodIds();
  const usage = getMoodUsage();
  const all = getMoodImages().map((i) => i.id);
  const fresh = all.filter((id) => !recent.includes(id));
  const unused = fresh.filter((id) => !usage.has(id));
  const candidates = unused.length ? unused : fresh.length ? fresh : all;
  const id = candidates[Math.floor(Math.random() * candidates.length)];
  setRecentMoodIds([...recent, id].slice(-5));
  return id;
}

/** The date's gallery pick or earlier draw, without drawing a new one. */
export function peekPendingDraw(iso: string): string | null {
  for (const id of [getStoredMoodPick(iso), getStoredMoodDraw(iso)]) {
    if (id && isKnownMoodImage(id)) return id;
  }
  return null;
}

/**
 * Image for a date that has no saved mood yet: the one picked in the gallery if there is
 * one, otherwise a random draw that is kept so card thumbnail and dialog show the same picture.
 */
export function getPendingDraw(iso: string): string {
  const pending = peekPendingDraw(iso);
  if (pending) return pending;
  const id = drawMoodImage();
  setStoredMoodDraw(iso, id);
  return id;
}

/** "Zufällig wählen": replaces the day's suggestion (and any gallery pick) with a fresh draw. */
export function rerollDraw(iso: string): string {
  removeStoredMoodPick(iso);
  const id = drawMoodImage();
  setStoredMoodDraw(iso, id);
  return id;
}

export const getMoodPick = (iso: string): string | null => getStoredMoodPick(iso);

export function setMoodPick(iso: string, imageId: string): void {
  setStoredMoodPick(iso, imageId);
}

export function clearPendingDraw(iso: string): void {
  removeStoredMoodDraw(iso);
  removeStoredMoodPick(iso);
}
