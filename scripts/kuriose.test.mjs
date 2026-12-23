import { describe, expect, it } from 'vitest';
import { parseKuriose } from './kuriose.mjs';

// Shape of a month page: day headings, day links, then the site footer after the last day.
const html = `
  <h2>30. Dezember</h2>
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

describe('parseKuriose', () => {
  it('keeps day links and drops site pages from the footer', () => {
    expect(parseKuriose(html, 12).map((x) => `${x.day}.${x.month}. ${x.name}`)).toEqual([
      '30.12. Tag der Apfeltasche',
      '31.12. Silvester'
    ]);
  });
});
