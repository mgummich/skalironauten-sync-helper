// Null-prototype lookup table so names like "&constructor;" or "&toString;" never resolve
// to Object.prototype properties on untrusted scraped HTML.
const ENTITIES = Object.freeze(
  Object.assign(Object.create(null), {
    amp: '&',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    auml: 'ä',
    ouml: 'ö',
    uuml: 'ü',
    Auml: 'Ä',
    Ouml: 'Ö',
    Uuml: 'Ü',
    szlig: 'ß'
  })
);

function isValidCodePoint(code) {
  return Number.isInteger(code) && code >= 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
}

/** Single-pass HTML entity decoder (named, decimal &#123;, and hex &#x2D;). */
export function ent(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[A-Za-z]+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const code = entity[1]?.toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return isValidCodePoint(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity] ?? match;
  });
}

/** Strips HTML comments, scripts, styles, and tags, then decodes entities and collapses whitespace. */
export function text(html) {
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script[^>]*>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return ent(stripped).replace(/\s+/g, ' ').trim();
}
