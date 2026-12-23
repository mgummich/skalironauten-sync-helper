/** Folds a German commemorative-day title for fuzzy comparison (lowercase, ASCII, no articles). */
export function normalizeName(value = '') {
  return value
    .toLocaleLowerCase('de-DE')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/&/g, ' und ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\b(der|die|das|den|dem|des|ein|eine|einen|einem|einer)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strips subtitle dashes and trailing country qualifiers ("... in den USA"). */
export function coreName(value = '') {
  return value
    .split(/\s+[–—]\s+|\s+-\s+/)[0]
    .replace(/\s+(?:in den|in der|in|aus)\s+(?:USA|Vereinigten Staaten|Deutschland|Großbritannien|Kanada|Japan).*$/i, '')
    .trim();
}

export function tokensFromNormalized(normStr) {
  return new Set(normStr ? normStr.split(' ').filter((x) => x.length > 1) : []);
}

export function tokens(value) {
  return tokensFromNormalized(normalizeName(value));
}

export function tokenSimilarity(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let overlap = 0;
  for (const token of setA) {
    if (setB.has(token)) overlap++;
  }
  return overlap / Math.max(setA.size, setB.size);
}

export function similarity(a, b) {
  return tokenSimilarity(tokens(a), tokens(b));
}

export function equivalent(a, b) {
  const normA = normalizeName(a);
  const normB = normalizeName(coreName(b));
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  return normA.length >= 8 && normB.length >= 8 && (normA.includes(normB) || normB.includes(normA));
}

export function sameEnoughPrepared(prepA, prepB) {
  if (!prepA.norm || !prepB.norm) return false;
  if (prepA.norm === prepB.norm) return true;
  if (prepA.norm.length >= 8 && prepB.norm.length >= 8 && (prepA.norm.includes(prepB.norm) || prepB.norm.includes(prepA.norm))) {
    return true;
  }
  return tokenSimilarity(prepA.tokens, prepB.tokens) >= 0.8;
}

export function prepareName(value) {
  const norm = normalizeName(value);
  return { norm, tokens: tokensFromNormalized(norm) };
}
