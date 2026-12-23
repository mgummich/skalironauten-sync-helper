// Parsing for kuriose-feiertage.de month pages, shared by the compare script and its tests.
import { ent, text } from './lib/html.mjs';

export { ent, text };
export const BASE = 'https://www.kuriose-feiertage.de';
export const KURIOSE_HOSTS = new Set(['www.kuriose-feiertage.de', 'kuriose-feiertage.de']);

// Site pages linked from the header/footer, not commemorative days. The footer sits after the
// last day heading of a month page, so without this filter they would land on the 28th–31st.
export const SITE_PAGE = /^\/(datenschutz|impressum|newsletter|themen|grounding|ueber-das-projekt|kontakt)\b/;

export function isKurioseSitePage(urlStr) {
  if (!urlStr) return false;
  try {
    const u = new URL(urlStr);
    return KURIOSE_HOSTS.has(u.hostname) && SITE_PAGE.test(u.pathname);
  } catch {
    return false;
  }
}

export function parseKuriose(html, month) {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script[^>]*>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style[^>]*>/gi, ' ');

  const tokenRe = /<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>|<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let day = null;
  const out = [];
  const seen = new Set();

  for (const match of cleaned.matchAll(tokenRe)) {
    if (match[1] !== undefined) {
      const heading = text(match[1]);
      const dayMatch = heading.match(/^(\d{1,2})\.\s*(?:[A-Za-zÄÖÜäöüß]+)?/);
      if (dayMatch && +dayMatch[1] >= 1 && +dayMatch[1] <= 31) {
        day = +dayMatch[1];
      }
      continue;
    }
    if (!day) continue;

    let url;
    try {
      url = new URL(ent(match[2]), BASE);
    } catch {
      continue;
    }
    if (!KURIOSE_HOSTS.has(url.hostname)) continue;
    if (url.pathname.startsWith('/kalender/') || url.pathname === '/' || url.pathname.length < 3) continue;
    if (SITE_PAGE.test(url.pathname)) continue;

    const name = text(match[3]);
    if (!name || name.length < 3 || name.length > 220) continue;

    const key = `${month}-${day}-${url.pathname}`;
    if (seen.has(key)) continue;
    seen.add(key);

    out.push({ day, month, name, url: url.href });
  }
  return out;
}
