/**
 * Privacyverklaring 2.0 en Hulp en contact (2026-12-11, TO 9.21)
 *
 * De pagina's web/public/privacy.html en support.html zijn statisch en worden
 * door de App Store, Google Play en de app (Instellingen) gelinkt. Deze test
 * borgt:
 *  SP-01  de URL's in de app (PRIVACY_URL, SUPPORT_URL) horen bij een bestaand bestand
 *  SP-02  geen scripts (CSP script-src 'self' en geen tracking op deze pagina's)
 *  SP-03  geen achtergebleven invulmarkeringen uit het concept
 *  SP-04  AVG art. 13: identiteit (naam, adres, KvK), contact, grondslagen,
 *         bewaartermijnen, verwerkers, doorgifte, rechten, klachtrecht AP
 *  SP-05  bewaartermijnen in de tekst gelijk aan de migraties (24 uur, 7 dagen, 30 dagen)
 *  SP-06  WCAG: lang="nl", één h1, geen zoomblokkade, tabellen met caption en
 *         th scope, scrollbare tabel bereikbaar met toetsenbord, navigatie met aria-current
 *  SP-07  zelfde contactadres op beide pagina's; pagina's linken naar elkaar
 *
 * Niet in deze test: kleurcontrast en weergave bij 200% zoom. Dat vraagt een
 * echte browser-renderer; jsdom berekent geen layout. Alternatief: handmatige
 * controle (contrast #4b5563 op #f9fafb = 7,2:1, #1d4ed8 op #f9fafb = 6,4:1;
 * maten in rem, max-width 45rem, tabellen scrollen horizontaal).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PRIVACY_URL, SUPPORT_URL } from '@digipot/shared/deelUrl'

const HIER = dirname(fileURLToPath(import.meta.url))
const PUBLIC = resolve(HIER, '../../public')
const MIGRATIES = resolve(HIER, '../../../supabase/migrations')
const CONTACT = 'digipot.galvanize197@passmail.com'

const lees = (bestand) => readFileSync(resolve(PUBLIC, bestand), 'utf8')
const parse = (html) => new DOMParser().parseFromString(html, 'text/html')
const tekst = (doc) => doc.body.textContent.replace(/\s+/g, ' ')

const PAGINAS = { privacy: lees('privacy.html'), support: lees('support.html') }

describe('SP-01 URL\'s uit de app wijzen naar bestaande pagina\'s', () => {
  it.each([[PRIVACY_URL, 'privacy.html'], [SUPPORT_URL, 'support.html']])('%s → %s', (url, bestand) => {
    expect(url).toBe(`https://digipotapp.nl/${bestand.replace('.html', '')}`)
    expect(readdirSync(PUBLIC)).toContain(bestand)
  })
})

describe.each(Object.entries(PAGINAS))('pagina %s', (naam, html) => {
  const doc = parse(html)

  it('SP-02 bevat geen scripts of inline event handlers', () => {
    expect(doc.querySelectorAll('script').length).toBe(0)
    expect(html).not.toMatch(/\son[a-z]+\s*=/i)
  })

  it('SP-03 bevat geen invulmarkeringen uit het concept', () => {
    expect(html).not.toMatch(/IN TE VULLEN|CONTROLEREN|AANNAME|\[DATUM/i)
  })

  it('SP-06 taal, één h1 en geen zoomblokkade', () => {
    expect(doc.documentElement.getAttribute('lang')).toBe('nl')
    expect(doc.querySelectorAll('h1').length).toBe(1)
    const viewport = doc.querySelector('meta[name="viewport"]').getAttribute('content')
    expect(viewport).not.toMatch(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/)
    expect(doc.title).toMatch(/Digipot$/)
  })

  it('SP-06 kopniveaus slaan geen niveau over', () => {
    let vorig = 1
    for (const kop of doc.querySelectorAll('h1, h2, h3, h4')) {
      const niveau = Number(kop.tagName[1])
      expect(niveau - vorig).toBeLessThanOrEqual(1)
      vorig = niveau
    }
  })

  it('SP-06 tabellen hebben een caption, kolomkoppen met scope en een toetsenbordbereikbare scrollregio', () => {
    for (const tabel of doc.querySelectorAll('table')) {
      expect(tabel.querySelector('caption')?.textContent.trim()).toBeTruthy()
      const koppen = tabel.querySelectorAll('th')
      expect(koppen.length).toBeGreaterThan(0)
      koppen.forEach((th) => expect(th.getAttribute('scope')).toBe('col'))
      const regio = tabel.closest('.tabel')
      expect(regio.getAttribute('role')).toBe('region')
      expect(regio.getAttribute('tabindex')).toBe('0')
      expect(doc.getElementById(regio.getAttribute('aria-labelledby'))).not.toBeNull()
    }
  })

  it('SP-06 navigatie markeert de huidige pagina', () => {
    const huidig = doc.querySelector('nav a[aria-current="page"]')
    expect(huidig.getAttribute('href')).toBe(`/${naam}`)
  })

  it('SP-07 contactadres en verwijzing naar de andere pagina', () => {
    expect(doc.querySelector(`a[href="mailto:${CONTACT}"]`)).not.toBeNull()
    const ander = naam === 'privacy' ? '/support' : '/privacy'
    expect(doc.querySelector(`a[href="${ander}"]`)).not.toBeNull()
    expect(tekst(doc)).toContain('KvK 52932605')
  })
})

describe('SP-04 privacyverklaring is AVG-compleet (art. 13)', () => {
  const t = tekst(parse(PAGINAS.privacy))

  it.each([
    ['verwerkingsverantwoordelijke', /Capica B\.V\..*Pelmolenlaan 2, 3447 GW Woerden.*52932605/],
    ['grondslag overeenkomst', /artikel 6 lid 1 onder b/],
    ['grondslag gerechtvaardigd belang', /artikel 6 lid 1 onder f/],
    ['IP-adres van de sessie', /IP-adres en type apparaat/],
    ['verwerkers', /Supabase.*Sentry.*PostHog.*Cloudflare/],
    ['doorgifte buiten de EU', /Data Privacy Framework|standaardcontractbepalingen/],
    ['recht op inzage', /in te zien/],
    ['recht op verbetering', /verbeteren/],
    ['recht op verwijdering', /te laten verwijderen/],
    ['recht op beperking', /beperken/],
    ['recht op overdraagbaarheid', /gangbaar bestandsformaat/],
    ['recht van bezwaar', /bezwaar/],
    ['reactietermijn', /binnen een maand/],
    ['klacht bij de AP', /Autoriteit Persoonsgegevens/],
    ['geautomatiseerde besluitvorming', /alleen door een computer/],
    ['verplichting tot verstrekken', /niet verplicht gegevens te geven/],
    ['cookie in de webversie', /cookie/],
  ])('%s', (_, patroon) => {
    expect(t).toMatch(patroon)
  })
})

describe('SP-05 bewaartermijnen gelijk aan de migraties', () => {
  const sql = readdirSync(MIGRATIES)
    .filter((f) => f.endsWith('.sql'))
    .map((f) => readFileSync(resolve(MIGRATIES, f), 'utf8'))
    .join('\n')
  const privacy = tekst(parse(PAGINAS.privacy))
  const support = tekst(parse(PAGINAS.support))

  it.each([
    ["INTERVAL '24 hours'", /na 24 uur automatisch gesloten/, /sluit na 24 uur automatisch/],
    ["INTERVAL '7 days'", /7 dagen na aanmaken automatisch verwijderd/, /Na 7 dagen wordt het helemaal verwijderd/],
    ["INTERVAL '30 days'", /maximaal 30 dagen een controleregel/, null],
  ])('%s', (interval, inPrivacy, inSupport) => {
    expect(sql).toContain(interval)
    expect(privacy).toMatch(inPrivacy)
    if (inSupport) expect(support).toMatch(inSupport)
  })

  it('reactietermijn support staat erin', () => {
    expect(support).toMatch(/binnen 5 werkdagen/)
  })
})
