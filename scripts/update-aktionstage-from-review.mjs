/**
 * Stage 3 of the monthly action-day refresh pipeline:
 * Merges new entries from `aktionstage_gesamt_pruefung.md` into `aktionstage.json`,
 * preserving curated existing descriptions/regions while dropping scraper site-page junk.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { isKurioseSitePage } from './kuriose.mjs';
import { prepareName, sameEnoughPrepared } from './lib/match.mjs';

const JSON_FILE = new URL('../aktionstage.json', import.meta.url);
const REVIEW_FILE = new URL('../aktionstage_gesamt_pruefung.md', import.meta.url);

function parseReview(md) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let current = null;

  for (const line of lines) {
    const header = line.match(/^- \*\*(\d{2})\.(\d{2})\. – (.+?)\*\*(?:\s+_\((.+?)\)_)?\s{0,2}$/);
    if (header) {
      if (current) out.push(current);
      current = {
        day: Number(header[1]),
        month: Number(header[2]),
        name: header[3].trim(),
        status: header[4]?.trim() ?? '',
        welcher: null,
        kuriose: null
      };
      continue;
    }
    // Any other entry or section starts something undated: don't attach its links to `current`.
    if (/^(- \*\*|#)/.test(line)) {
      if (current) out.push(current);
      current = null;
      continue;
    }
    if (!current) continue;
    const welcher = line.match(/^\s+- welcher-tag-ist-heute:\s+(https:\/\/\S+)/);
    if (welcher) current.welcher = welcher[1];
    const kuriose = line.match(/^\s+- kuriose-feiertage:\s+(https:\/\/\S+)/);
    if (kuriose) current.kuriose = kuriose[1];
  }
  if (current) out.push(current);
  return out;
}

function makeNew(entry) {
  const isKurioseOnly = Boolean(entry.kuriose && !entry.welcher);
  const source = entry.welcher || entry.kuriose;
  return {
    name: entry.name,
    category: isKurioseOnly ? 'Fun & Kuriose Tage' : 'Kultur & Gesellschaft',
    region: 'International',
    month: entry.month,
    day: entry.day,
    beschreibung: `${isKurioseOnly ? 'Kurioser ' : ''}Gedenk- und Aktionstag (${entry.name}).`,
    quelle: source
  };
}

const existing = JSON.parse(await readFile(JSON_FILE, 'utf8'));
const review = parseReview(await readFile(REVIEW_FILE, 'utf8'));

if (review.length < 2500) {
  throw new Error(`Unified review parse unexpectedly small: ${review.length}`);
}

// Drop site pages (Datenschutz, Newsletter, ...) that older scrapes let in as days.
const merged = existing.filter((x) => !isKurioseSitePage(x.quelle));
const removed = existing.length - merged.length;

// Index by month-day with precomputed normalized tokens for O(1) bucket lookups.
const byDate = new Map();
const addIndexed = (entry, prepared = prepareName(entry.name)) => {
  const key = `${entry.month}-${entry.day}`;
  const bucket = byDate.get(key);
  if (bucket) bucket.push(prepared);
  else byDate.set(key, [prepared]);
};
for (const entry of merged) addIndexed(entry);

let added = 0;
let preserved = 0;

for (const candidate of review) {
  if (isKurioseSitePage(candidate.kuriose)) continue;
  const bucket = byDate.get(`${candidate.month}-${candidate.day}`) || [];
  const candidatePrep = prepareName(candidate.name);
  if (bucket.some((existingPrep) => sameEnoughPrepared(existingPrep, candidatePrep))) {
    preserved++;
    continue;
  }
  const created = makeNew(candidate);
  merged.push(created);
  addIndexed(created, candidatePrep);
  added++;
}

merged.sort((a, b) => a.month - b.month || a.day - b.day || a.name.localeCompare(b.name, 'de'));

await writeFile(JSON_FILE, `${JSON.stringify(merged, null, 2)}\n`);
console.log(`Existing entries: ${existing.length}`);
console.log(`Review entries: ${review.length}`);
console.log(`Matched existing: ${preserved}`);
console.log(`Added new: ${added}`);
console.log(`Removed site pages: ${removed}`);
console.log(`Final entries: ${merged.length}`);
