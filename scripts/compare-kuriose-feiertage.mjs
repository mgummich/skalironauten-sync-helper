/**
 * Stage 2 of the monthly action-day refresh pipeline:
 * Cross-checks `aktionstage_welcher_tag_pruefung.md` against the 12 month pages of
 * kuriose-feiertage.de and writes `aktionstage_kuriose_feiertage_abgleich.md` plus
 * the unified review list `aktionstage_gesamt_pruefung.md`.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { BASE, KURIOSE_HOSTS, parseKuriose } from './kuriose.mjs';
import { fetchHtml } from './lib/http.mjs';
import { coreName, equivalent, normalizeName, similarity } from './lib/match.mjs';

const SOURCE = new URL('../aktionstage_welcher_tag_pruefung.md', import.meta.url);
const OUT = new URL('../aktionstage_kuriose_feiertage_abgleich.md', import.meta.url);
const MERGED_OUT = new URL('../aktionstage_gesamt_pruefung.md', import.meta.url);
const MONTHS = ['januar', 'februar', 'maerz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const MONTH_LABELS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const get = (url) => fetchHtml(url, { allowedHosts: KURIOSE_HOSTS, backoffMs: 500 });

function parseSource(md) {
  const rows = [];
  const re = /- \*\*(\d{2})\.(\d{2})\. – (.+?)\*\*\s{2}\n\s+(https:\/\/welcher-tag-ist-heute\.org\/[^\s]+)/g;
  for (const m of md.matchAll(re)) {
    rows.push({ day: +m[1], month: +m[2], name: m[3].trim(), url: m[4] });
  }
  return rows;
}

function parseUnresolved(md) {
  const rows = [];
  const re = /- \*\*Datum offen – (.+?)\*\*\s{2}\n\s+(https:\/\/welcher-tag-ist-heute\.org\/[^\s]+)/g;
  for (const m of md.matchAll(re)) {
    rows.push({ name: m[1].trim(), url: m[2] });
  }
  return rows;
}

const sourceMd = await readFile(SOURCE, 'utf8');
const source = parseSource(sourceMd);
const unresolved = parseUnresolved(sourceMd);
const kuriose = [];

for (let i = 0; i < MONTHS.length; i++) {
  const url = `${BASE}/kalender/${MONTHS[i]}/`;
  const items = parseKuriose(await get(url), i + 1);
  console.log(`${MONTH_LABELS[i]}: ${items.length}`);
  kuriose.push(...items);
}
if (kuriose.length < 1500) throw new Error(`Only ${kuriose.length} kuriose entries parsed`);

const byDate = new Map();
for (const k of kuriose) {
  const key = `${k.month}-${k.day}`;
  if (!byDate.has(key)) byDate.set(key, []);
  byDate.get(key).push(k);
}

const exact = [];
const probable = [];
const onlySource = [];
const used = new Set();

for (const s of source) {
  const candidates = byDate.get(`${s.month}-${s.day}`) || [];
  const hit = candidates.find((k) => equivalent(s.name, k.name));
  if (hit) {
    exact.push({ s, k: hit });
    used.add(hit.url);
    continue;
  }
  const ranked = candidates
    .map((k) => ({ k, score: similarity(s.name, coreName(k.name)) }))
    .sort((a, b) => b.score - a.score);
  if (ranked[0]?.score >= 0.55) {
    probable.push({ s, k: ranked[0].k, score: ranked[0].score });
    used.add(ranked[0].k.url);
  } else {
    onlySource.push(s);
  }
}
const onlyKuriose = kuriose.filter((k) => !used.has(k.url));

const pad2 = (n) => String(n).padStart(2, '0');

const lines = [
  '# Abgleich mit kuriose-feiertage.de',
  '',
  '> Automatischer Vollabgleich der Prüfliste von welcher-tag-ist-heute.org gegen die zwölf Monatsseiten des Kalenders von kuriose-feiertage.de. Matching erfolgt primär über Datum + normalisierten deutschen Namen; ähnliche Namen werden separat als mögliche Treffer ausgewiesen.',
  '',
  `- Einträge in welcher-tag-ist-heute-Prüfliste mit aufgelöstem Datum: **${source.length}**`,
  `- Aus kuriose-feiertage.de gelesene Kalender-Einträge: **${kuriose.length}**`,
  `- Sichere Treffer: **${exact.length}**`,
  `- Mögliche Namensvarianten: **${probable.length}**`,
  `- Nur bei welcher-tag-ist-heute gefunden: **${onlySource.length}**`,
  `- Nicht zugeordnet bei kuriose-feiertage.de: **${onlyKuriose.length}**`,
  '',
  '## Kontrollfall',
  ''
];
const appleExact = exact.find(({ s }) => /tag der apfeltasche/i.test(s.name));
const appleProb = probable.find(({ s }) => /tag der apfeltasche/i.test(s.name));
lines.push(`- Tag der Apfeltasche: **${appleExact ? 'sicherer Treffer' : appleProb ? 'möglicher Treffer' : 'kein Treffer'}**`);
if (appleExact) lines.push(`  - welcher-tag-ist-heute: ${appleExact.s.url}`, `  - kuriose-feiertage: ${appleExact.k.url}`);
if (appleProb) lines.push(`  - welcher-tag-ist-heute: ${appleProb.s.url}`, `  - kuriose-feiertage: ${appleProb.k.url}`);

lines.push('', '## Mögliche Namensvarianten', '');
for (const x of probable.sort((a, b) => a.s.month - b.s.month || a.s.day - b.s.day || b.score - a.score)) {
  lines.push(
    `- **${pad2(x.s.day)}.${pad2(x.s.month)}. – ${x.s.name}** ↔ ${x.k.name} _(Ähnlichkeit ${Math.round(x.score * 100)} %)_  `,
    `  ${x.s.url}  `,
    `  ${x.k.url}`
  );
}
lines.push('', '## Nur bei welcher-tag-ist-heute gefunden', '');
for (const s of onlySource.sort((a, b) => a.month - b.month || a.day - b.day || a.name.localeCompare(b.name, 'de'))) {
  lines.push(`- **${pad2(s.day)}.${pad2(s.month)}. – ${s.name}**  `, `  ${s.url}`);
}
lines.push(
  '',
  '## Nicht zugeordnet bei kuriose-feiertage.de',
  '',
  '> Diese Liste bedeutet nicht automatisch „fehlt bei welcher-tag-ist-heute“: Einträge können unter stark abweichenden Namen geführt sein oder vom automatischen Matching nicht erkannt worden sein.',
  ''
);
for (const k of onlyKuriose.sort((a, b) => a.month - b.month || a.day - b.day || a.name.localeCompare(b.name, 'de'))) {
  lines.push(`- **${pad2(k.day)}.${pad2(k.month)}. – ${k.name}**  `, `  ${k.url}`);
}
await writeFile(OUT, `${lines.join('\n')}\n`);

const matchBySourceUrl = new Map();
for (const x of exact) matchBySourceUrl.set(x.s.url, { type: 'beide', k: x.k });
for (const x of probable) matchBySourceUrl.set(x.s.url, { type: 'namensvariante', k: x.k, score: x.score });

const merged = [];
for (const s of source) {
  const match = matchBySourceUrl.get(s.url);
  merged.push({
    day: s.day,
    month: s.month,
    name: s.name,
    sourceUrl: s.url,
    kurioseUrl: match?.k.url ?? null,
    kurioseName: match?.k.name ?? null,
    kind: match?.type ?? 'nur-welcher',
    score: match?.score ?? null
  });
}
for (const k of onlyKuriose) {
  merged.push({
    day: k.day,
    month: k.month,
    name: coreName(k.name),
    sourceUrl: null,
    kurioseUrl: k.url,
    kurioseName: k.name,
    kind: 'nur-kuriose',
    score: null
  });
}
merged.sort((a, b) => a.month - b.month || a.day - b.day || a.name.localeCompare(b.name, 'de'));

const mergedLines = [
  '# Gemeinsame Prüfliste besonderer Tage',
  '',
  '> Zusammengeführt aus welcher-tag-ist-heute.org und kuriose-feiertage.de. Sichere Treffer und wahrscheinliche Namensvarianten wurden zu einem Eintrag zusammengeführt. Noch keine Übernahme in `aktionstage.json` und noch keine Recherche nach Primär-/offiziellen Quellen.',
  '',
  `- Einträge mit Datum nach Zusammenführung: **${merged.length}**`,
  `- Zusammengeführte sichere Treffer: **${exact.length}**`,
  `- Zusammengeführte wahrscheinliche Namensvarianten: **${probable.length}**`,
  `- Nur welcher-tag-ist-heute: **${onlySource.length}**`,
  `- Nur kuriose-feiertage.de bzw. dort nicht automatisch zugeordnet: **${onlyKuriose.length}**`,
  `- Ohne aufgelöstes Datum aus welcher-tag-ist-heute: **${unresolved.length}**`,
  ''
];
let currentMonth = 0;
for (const x of merged) {
  if (x.month !== currentMonth) {
    currentMonth = x.month;
    mergedLines.push(`## ${MONTH_LABELS[x.month - 1]}`, '');
  }
  const badge =
    x.kind === 'beide'
      ? 'beide Quellen'
      : x.kind === 'namensvariante'
        ? 'beide Quellen, Name abweichend'
        : x.kind === 'nur-welcher'
          ? 'nur welcher-tag-ist-heute'
          : 'nur kuriose-feiertage';
  mergedLines.push(`- **${pad2(x.day)}.${pad2(x.month)}. – ${x.name}** _(${badge})_  `);
  if (x.sourceUrl) mergedLines.push(`  - welcher-tag-ist-heute: ${x.sourceUrl}`);
  if (x.kurioseUrl) {
    const suffix = x.kurioseName && normalizeName(x.kurioseName) !== normalizeName(x.name) ? ` — „${x.kurioseName}“` : '';
    mergedLines.push(`  - kuriose-feiertage: ${x.kurioseUrl}${suffix}`);
  }
  if (x.kind === 'namensvariante') mergedLines.push(`  - automatische Ähnlichkeit: ${Math.round(x.score * 100)} %`);
}
if (unresolved.length) {
  mergedLines.push('', '## Datum nicht aufgelöst', '');
  for (const x of unresolved) mergedLines.push(`- **${x.name}**  `, `  - welcher-tag-ist-heute: ${x.url}`);
}
mergedLines.push(
  '',
  '## Prüfhinweise',
  '',
  '- Diese Datei ist die gemeinsame Sichtprüfungs-Liste beider Entdeckungsquellen.',
  '- Einträge mit „Name abweichend“ sollten vor einer späteren Übernahme manuell geprüft werden.',
  '- „Nur kuriose-feiertage“ kann auch Fälle enthalten, die wegen stark unterschiedlicher Bezeichnungen nicht automatisch gematcht wurden.',
  '- Für die spätere Produktivliste sollen statt dieser Entdeckungsquellen nach Möglichkeit Primär-/offizielle Quellen recherchiert werden.'
);
await writeFile(MERGED_OUT, `${mergedLines.join('\n')}\n`);

console.log(
  `Wrote comparison: exact=${exact.length}, probable=${probable.length}, sourceOnly=${onlySource.length}, kurioseUnmatched=${onlyKuriose.length}`
);
console.log(`Wrote merged review: dated=${merged.length}, unresolved=${unresolved.length}`);
