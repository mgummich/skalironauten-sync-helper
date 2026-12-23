// Parsing for the kuriose-feiertage.de month pages, shared by the compare script and its test.
export const BASE = 'https://www.kuriose-feiertage.de';

// Site pages linked from the header/footer, not commemorative days. The footer sits after the
// last day heading of a month page, so without this they land on the 28th–31st.
export const SITE_PAGE = /^\/(datenschutz|impressum|newsletter|themen|grounding|ueber-das-projekt|kontakt)\b/;

const ENTITIES = { amp: '&', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß' };

// Single pass, so a decoded '&' is never decoded again (&amp;quot; -> &quot;).
export function ent(s) {
  return s.replace(/&(#\d+|[A-Za-z]+);/g, (m, e) => (e[0] === '#' ? String.fromCodePoint(+e.slice(1)) : ENTITIES[e] ?? m));
}
export function text(s) { return ent(s.replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim(); }

export function parseKuriose(html, month) {
  const cleaned=html.replace(/<script[\s\S]*?<\/script[^>]*>/gi,' ').replace(/<style[\s\S]*?<\/style[^>]*>/gi,' ');
  const tokenRe=/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>|<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let day=null; const out=[]; const seen=new Set();
  for(const m of cleaned.matchAll(tokenRe)) {
    if(m[1]!==undefined) {
      const h=text(m[1]); const dm=h.match(/^(\d{1,2})\.\s*(?:[A-Za-zÄÖÜäöüß]+)?/);
      if(dm && +dm[1]>=1 && +dm[1]<=31) day=+dm[1];
      continue;
    }
    if(!day) continue;
    let u; try { u=new URL(ent(m[2]),BASE); } catch { continue; }
    if(u.hostname!=='www.kuriose-feiertage.de' && u.hostname!=='kuriose-feiertage.de') continue;
    if(u.pathname.startsWith('/kalender/') || u.pathname==='/' || u.pathname.length<3) continue;
    if(SITE_PAGE.test(u.pathname)) continue;
    const name=text(m[3]); if(!name || name.length<3 || name.length>220) continue;
    const key=`${month}-${day}-${u.pathname}`; if(seen.has(key)) continue; seen.add(key);
    out.push({day,month,name,url:u.href});
  }
  return out;
}
