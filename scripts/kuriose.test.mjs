import { describe, expect, it } from 'vitest';
import { ent, isKurioseSitePage, parseKuriose, text } from './kuriose.mjs';
import { coreName, equivalent, prepareName, sameEnoughPrepared } from './lib/match.mjs';

// Shape of a month page: day headings, day links, then the site footer after the last day.
const html = `
  <h2>30. Dezember</h2>
  <!-- <a href="/fake-comment-day/">Hidden Comment Day</a> -->
  <a href="/tag-der-apfeltasche/">Tag der Apfeltasche</a>
  <h2>31. Dezember</h2>
  <a href="https://www.kuriose-feiertage.de/silvester/">Silvester</a>
  <a href="/kalender/januar/">Januar</a>
  <footer>
    <a href="/datenschutz/#newsletter">Jetzt kostenlos anmelden</a>
    <a href="/datenschutz/">Datenschutzerklärung</a>
    <a href="/themen/">Alle Themen im Überblick</a>
    <a href="/grounding/sven-giese/">Grounding Page Sven Giese</a>
    <a href="/ueber-das-projekt/">Über das Projekt</a>
  </footer>`;

describe('parseKuriose & html utilities', () => {
  it('keeps day links, ignores HTML comments, and drops site pages from the footer', () => {
    expect(parseKuriose(html, 12).map((x) => `${x.day}.${x.month}. ${x.name}`)).toEqual([
      '30.12. Tag der Apfeltasche',
      '31.12. Silvester'
    ]);
  });

  it('decodes named, decimal, and hex HTML entities in a single pass', () => {
    expect(ent('A &amp; B &#x2D; &#8211; &amp;quot;')).toBe('A & B - – &quot;');
  });

  it('guards against Object.prototype entity names and out-of-range code points', () => {
    expect(ent('&constructor; &toString; &__proto__; &#99999999; &#xD800;')).toBe(
      '&constructor; &toString; &__proto__; &#99999999; &#xD800;'
    );
    expect(text('Hello <!-- secret --> <script>alert(1)</script> &amp; World')).toBe('Hello & World');
  });

  it('checks exact kuriose-feiertage hostnames safely', () => {
    expect(isKurioseSitePage('https://www.kuriose-feiertage.de/datenschutz/')).toBe(true);
    expect(isKurioseSitePage('https://evilkuriose-feiertage.de/datenschutz/')).toBe(false);
    expect(isKurioseSitePage('not-a-valid-url')).toBe(false);
  });
});

describe('match utilities', () => {
  it('matches equivalent German day names and strips country suffixes', () => {
    expect(coreName('Tag der Apfeltasche – Apple Turnover Day in den USA')).toBe('Tag der Apfeltasche');
    expect(equivalent('Tag der Apfeltasche', 'Tag der Apfeltasche in den USA')).toBe(true);
    expect(sameEnoughPrepared(prepareName('Welt-Autismus-Tag'), prepareName('Weltautismustag'))).toBe(false);
    expect(sameEnoughPrepared(prepareName('Tag der Katze'), prepareName('Der Tag der Katze'))).toBe(true);
  });
});
