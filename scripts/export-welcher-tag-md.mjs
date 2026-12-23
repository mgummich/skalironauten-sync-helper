/**
 * Stage 1 of the monthly action-day refresh pipeline:
 * Crawls welcher-tag-ist-heute.org category indexes and detail pages to produce
 * `aktionstage_welcher_tag_pruefung.md` for human/automated cross-checking.
 */
import { writeFile } from 'node:fs/promises';
import { ent, text } from './lib/html.mjs';
import { fetchHtml, wait } from './lib/http.mjs';

const ALLOWED_HOSTS = new Set(['welcher-tag-ist-heute.org', 'www.welcher-tag-ist-heute.org']);
const INDEXES = [
  { url: 'https://welcher-tag-ist-heute.org/aktionstage/', section: 'Aktionstage' },
  { url: 'https://welcher-tag-ist-heute.org/feiertage/', section: 'Feiertage/Thementage' },
  { url: 'https://welcher-tag-ist-heute.org/gedenktage/', section: 'Gedenktage' }
];
const YEAR = Number(process.env.TARGET_YEAR || new Date().getUTCFullYear());
const OUT = new URL('../aktionstage_welcher_tag_pruefung.md', import.meta.url);
const delay = Number(process.env.IMPORT_DELAY_MS || 120);
const concurrency = Number(process.env.IMPORT_CONCURRENCY || 6);

const get = (url) => fetchHtml(url, { allowedHosts: ALLOWED_HOSTS, backoffMs: 400 });

function links(html, index) {
  const out = [];
  const basePath = new URL(index.url).pathname;
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const url = new URL(ent(match[1]), index.url);
      url.hash = '';
      url.search = '';
      if (url.hostname !== 'welcher-tag-ist-heute.org') continue;
      if (!url.pathname.startsWith(basePath) || url.pathname === basePath) continue;
      const name = text(match[2]);
      if (!name || name.length > 180) continue;
      out.push({ url: url.href, name, section: index.section });
    } catch {
      /* ignore invalid href */
    }
  }
  return out;
}

const MONTH_MAP = {
  januar: 1,
  februar: 2,
  märz: 3,
  maerz: 3,
  april: 4,
  mai: 5,
  juni: 6,
  juli: 7,
  august: 8,
  september: 9,
  oktober: 10,
  november: 11,
  dezember: 12
};

function extractDate(html) {
  const plain = text(html);
  for (const match of plain.matchAll(/\bam\s+(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g)) {
    if (+match[3] === YEAR) return { day: +match[1], month: +match[2] };
  }
  const match = plain.match(
    /(?:findet\s+(?:jedes\s+jahr|jährlich)\s+am|jährlich\s+am)\s+(\d{1,2})\.?\s*(Januar|Februar|März|Maerz|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)/i
  );
  if (!match) return null;
  return { day: +match[1], month: MONTH_MAP[match[2].toLocaleLowerCase('de-DE')] };
}

async function pool(items, fn) {
  let cursor = 0;
  const out = new Array(items.length);
  async function worker() {
    for (;;) {
      const idx = cursor++;
      if (idx >= items.length) return;
      out[idx] = await fn(items[idx], idx);
      await wait(delay);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return out;
}

const MONTH_NAMES = [
  null,
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember'
];

async function main() {
  const byUrl = new Map();
  const indexStats = [];

  for (const index of INDEXES) {
    const found = links(await get(index.url), index);
    indexStats.push({ ...index, count: found.length });
    for (const entry of found) {
      const key = entry.url.toLowerCase();
      const existing = byUrl.get(key);
      if (existing) {
        existing.sections = [...new Set([...existing.sections, entry.section])];
        if (entry.name.length > existing.name.length) existing.name = entry.name;
      } else {
        byUrl.set(key, { url: entry.url, name: entry.name, sections: [entry.section] });
      }
    }
  }

  const discovered = [...byUrl.values()];
  if (discovered.length < 800) throw new Error(`Only ${discovered.length} unique day links discovered`);

  const details = await pool(discovered, async (entry, index) => {
    try {
      const html = await get(entry.url);
      const d = extractDate(html);
      if (process.stdout.isTTY) {
        process.stdout.write(`\r${index + 1}/${discovered.length}`);
      } else if ((index + 1) % 200 === 0 || index + 1 === discovered.length) {
        console.log(`Fetched ${index + 1}/${discovered.length}`);
      }
      return { ...entry, day: d?.day ?? null, month: d?.month ?? null };
    } catch (error) {
      return { ...entry, day: null, month: null, error: error.message };
    }
  });
  if (process.stdout.isTTY) process.stdout.write('\n');

  details.sort(
    (a, b) => (a.month ?? 99) - (b.month ?? 99) || (a.day ?? 99) - (b.day ?? 99) || a.name.localeCompare(b.name, 'de')
  );

  const lines = [
    '# Besondere Tage von welcher-tag-ist-heute.org',
    '',
    '> Prüffassung aus den Bereichen Aktionstage, Feiertage/Thementage und Gedenktage. Noch keine externe Quellenrecherche und keine Übernahme in `aktionstage.json`.',
    '',
    `- Eindeutige Detailseiten nach Deduplizierung: **${details.length}**`,
    `- Zieljahr für variable Datumsangaben: **${YEAR}**`,
    '',
    '## Erfasste Website-Bereiche',
    '',
    ...indexStats.map((x) => `- ${x.section}: ${x.count} gefundene Links – ${x.url}`),
    ''
  ];

  let currentMonth = -1;
  for (const entry of details) {
    const month = entry.month ?? 0;
    if (month !== currentMonth) {
      currentMonth = month;
      lines.push(`## ${month ? MONTH_NAMES[month] : 'Datum nicht aufgelöst'}`, '');
    }
    const label =
      entry.day && entry.month ? `${String(entry.day).padStart(2, '0')}.${String(entry.month).padStart(2, '0')}.` : 'Datum offen';
    lines.push(`- **${label} – ${entry.name}**  `, `  ${entry.url}  `, `  _Website-Bereich: ${entry.sections.join(', ')}_`);
  }

  const apple = details.find((x) => /tag der apfeltasche/i.test(x.name));
  lines.push(
    '',
    '## Prüfhinweise',
    '',
    '- Diese Datei ist nur zur Sichtprüfung gedacht.',
    '- `welcher-tag-ist-heute.org` ist hier lediglich die Entdeckungsquelle.',
    '- Primär-/offizielle Quellen werden erst nach Freigabe dieser Liste ergänzt.',
    `- Kontrollwert „Tag der Apfeltasche“: **${apple ? `${String(apple.day).padStart(2, '0')}.${String(apple.month).padStart(2, '0')}. – ${apple.url}` : 'NICHT GEFUNDEN'}**`
  );
  await writeFile(OUT, `${lines.join('\n')}\n`);
  console.log(`Wrote ${details.length} unique entries to ${OUT.pathname}`);
  console.log(`Tag der Apfeltasche: ${apple ? `${apple.day}.${apple.month}. ${apple.url}` : 'NOT FOUND'}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
