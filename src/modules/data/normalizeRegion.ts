/**
 * Source regions scraped from Wikipedia with flag icons carry each flag's ASCII alt text
 * followed by a non-breaking space (\u00a0) and the display name, e.g. "Agypten\u00a0Ägypten"
 * or concatenated "Deutschland\u00a0DeutschlandFrankreich\u00a0Frankreich".
 *
 * At every \u00a0, drop the longest suffix on the left that (diacritics-folded) equals the
 * prefix on the right, using an index map so 1-to-2 expansions like "ß" -> "ss" slice
 * raw character boundaries accurately.
 */

const NBSP = '\u00a0';

const KNOWN_REPLACEMENTS: readonly [RegExp, string][] = [
  [/Korea Nord\u00a0Nordkorea/g, 'Nordkorea'],
  [/Korea Sud\u00a0Südkorea/g, 'Südkorea'],
  [/KönigreichProvinz \u00a0/g, 'Königreich, Provinz '],
  [/\bRussland RusslandBelarus\b/g, 'Russland, Belarus'],
  [/\bRussland RusslandGUS\b/g, 'Russland, GUS'],
  [/\b(Russland|Ukraine) \1\b/g, '$1']
];

function foldChar(ch: string): string {
  if (ch === 'ß' || ch === 'ẞ') return 'ss';
  if (ch === NBSP) return ' ';
  return ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Folded lowercase string plus rawEnd[i] = index in `raw` where `folded.slice(0, i)` ends. */
function foldWithMap(raw: string): { folded: string; rawIndex: number[] } {
  let folded = '';
  const rawIndex = [0];
  let offset = 0;
  for (const ch of raw) {
    const f = foldChar(ch);
    offset += ch.length;
    for (let i = 0; i < f.length; i++) {
      folded += f[i];
      rawIndex.push(offset);
    }
  }
  return { folded, rawIndex };
}

const POST_REPLACEMENTS: readonly [RegExp, string][] = [
  [/^Alaska, Vereinigte Staaten USA$/, 'Alaska, Vereinigte Staaten'],
  [/^China, Volksrepublik China$/, 'Volksrepublik China'],
  [/^Deutschland Demokratische Republik 1949 Deutsche Demokratische Republik$/, 'Deutsche Demokratische Republik'],
  [/^Guinea-a Guinea$/, 'Guinea'],
  [/^Kongo, (Demokratische )?Republik Kongo$/, '$1Republik Kongo'],
  [/^Moldau Republik Moldau$/, 'Republik Moldau'],
  [/^Naoero Nauru$/, 'Nauru'],
  [/^Saint Kitts Nevis St\. Kitts und Nevis$/, 'St. Kitts und Nevis'],
  [/^Salzburg Land Salzburg$/, 'Land Salzburg'],
  [/^Syrien \d{4} Syrien$/, 'Syrien'],
  [/^USA-, Wisconsin, Vereinigte Staaten USA$/, 'Wisconsin, Vereinigte Staaten'],
  [/^Welt international$/i, 'International'],
  [/^Zypern Republik Zypern$/, 'Republik Zypern']
];

export function normalizeRegion(region: string): string {
  if (!region) return '';
  let s = region;
  for (const [pattern, replacement] of KNOWN_REPLACEMENTS) {
    s = s.replace(pattern, replacement);
  }
  let at = s.indexOf(NBSP);
  while (at !== -1) {
    const left = s.slice(0, at);
    const right = s.slice(at + 1);
    const { folded: fl, rawIndex } = foldWithMap(left);
    const { folded: fr } = foldWithMap(right);
    let cut = 0;
    for (let k = Math.min(fl.length, fr.length); k >= 3; k--) {
      if (fl.slice(fl.length - k) === fr.slice(0, k)) {
        cut = k;
        break;
      }
    }
    const rawCutAt = rawIndex[fl.length - cut] ?? left.length;
    const kept = left.slice(0, rawCutAt).trim();
    // No cut: the nbsp was just a space inside one name ("Burkina Faso").
    const sep = kept === '' ? '' : cut === 0 || /[,/]$/.test(kept) ? ' ' : ', ';
    s = kept + sep + right;
    at = s.indexOf(NBSP, kept.length + sep.length);
  }
  s = s.charAt(0).toUpperCase() + s.slice(1);
  for (const [pattern, replacement] of POST_REPLACEMENTS) {
    s = s.replace(pattern, replacement);
  }
  return s;
}
