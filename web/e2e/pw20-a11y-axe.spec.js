/**
 * e2e/pw20-a11y-axe.spec.js — PW-20: automatische toegankelijkheidscontrole (axe)
 *
 * Teststrategie stap 4 (TO 9.38). Elk scherm en elke modal wordt met axe-core
 * gescand op WCAG 2.0/2.1/2.2 niveau A en AA. Een overtreding laat de test falen
 * met de regel-ID, de impact en de CSS-selector van het element.
 *
 * Wat axe níet vindt (en dus handmatig/elders getest blijft): logische
 * focusvolgorde (PW-5), bruikbaarheid op 200% zoom (PW-6), begrijpelijkheid van
 * teksten en screenreader-gedrag in de praktijk. axe vindt naar schatting een
 * derde tot de helft van de WCAG-problemen; nul meldingen is geen garantie.
 */

import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './fixtures.js'
import {
  maakSupabaseClient, maakTestPotje, maakDeelnemer, maakTransactie,
  setAuthInBrowser, verwijderTestPotje, nieuweTestDeviceId, laadGedeeldeSessie,
} from './helpers.js'

const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** Scant de pagina (of alleen `binnen`) en faalt met een leesbare lijst. */
async function controleer(page, scherm, binnen) {
  let bouwer = new AxeBuilder({ page }).withTags(WCAG_AA)
  if (binnen) bouwer = bouwer.include(binnen)
  const { violations } = await bouwer.analyze()
  const lijst = violations.map(v =>
    `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.map(n => n.target.join(' ')).join('\n    ')}`)
  expect(lijst, `axe-overtredingen op ${scherm}:\n${lijst.join('\n')}`).toEqual([])
}

test.describe('PW-20: toegankelijkheid (axe, WCAG 2.2 AA)', () => {
  let supabase, potje, deelnemer, session, deviceId

  test.beforeEach(async () => {
    supabase = maakSupabaseClient()
    deviceId = nieuweTestDeviceId()
    potje = await maakTestPotje(supabase, '[E2E] PW-20 Toegankelijkheid')
    const r = await maakDeelnemer(supabase, potje.id, 'Toegankelijk', deviceId)
    deelnemer = r.deelnemer
    session = r.session
    await maakTransactie(potje.id, deelnemer.id, 'storting', 30.00, deviceId)
  })

  test.afterEach(async () => {
    if (potje) await verwijderTestPotje(supabase, potje.id)
  })

  async function openOverzicht(page) {
    await page.goto('/')
    await setAuthInBrowser(page, session)
    await page.goto(`/potje/${potje.id}`)
    await expect(page.getByRole('cell', { name: /Toegankelijk.*jij|jij.*Toegankelijk/i })).toBeVisible({ timeout: 8000 })
  }

  test('PW-20a: nieuw potje, leeg en ingevuld (knop actief)', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: /Potje aanmaken/i })).toBeVisible({ timeout: 8000 })
    await controleer(page, 'Nieuw potje')
    // Een uitgeschakelde knop telt niet mee voor contrast (WCAG 1.4.3): ook de
    // actieve knop scannen.
    await page.getByLabel(/Naam van het potje/i).fill('Weekendje weg')
    await expect(page.getByRole('button', { name: /Potje aanmaken/i })).toBeEnabled()
    // .knop heeft een opacity-transitie (0,2 s): pas scannen als die klaar is,
    // anders meet axe een halfdoorzichtige knop (vals contrastprobleem).
    await expect(page.getByRole('button', { name: /Potje aanmaken/i })).toHaveCSS('opacity', '1')
    await controleer(page, 'Nieuw potje (ingevuld)')
  })

  test('PW-20b: meedoen als gast', async ({ page }) => {
    const anderPotje = await maakTestPotje(supabase, '[E2E] PW-20 Gast')
    try {
      await page.goto('/')
      await setAuthInBrowser(page, laadGedeeldeSessie().session)
      await page.goto(`/potje/${anderPotje.id}`)
      await expect(page.getByRole('heading', { name: /Meedoen aan/i })).toBeVisible({ timeout: 8000 })
      await controleer(page, 'Meedoen')
    } finally {
      await verwijderTestPotje(supabase, anderPotje.id)
    }
  })

  test('PW-20c: overzicht, detail-sheet en de modals betaling, afmelden en sluiten', async ({ page }) => {
    // Een betaling zorgt dat de rode kaart en rode bedragen in de detail-sheet zichtbaar zijn.
    await maakTransactie(potje.id, deelnemer.id, 'betaling', 10.00, deviceId)
    await openOverzicht(page)
    await controleer(page, 'Overzicht')

    await page.getByRole('button', { name: /^Details van Toegankelijk/ }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await controleer(page, 'Detail-sheet deelnemer')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).not.toBeVisible()

    await page.getByRole('button', { name: /^Betaling$/i }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await controleer(page, 'Modal betaling')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).not.toBeVisible()

    await page.getByRole('button', { name: /^Afmelden$/i }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await controleer(page, 'Modal afmelden')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).not.toBeVisible()

    await page.getByRole('button', { name: /Pot sluiten/i }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await controleer(page, 'Modal sluiten')
  })

  test('PW-20d: storten', async ({ page }) => {
    await page.goto('/')
    await setAuthInBrowser(page, session)
    await page.goto(`/potje/${potje.id}/storten`)
    await expect(page.getByRole('group', { name: 'Standaardbedragen' })).toBeVisible({ timeout: 8000 })
    await controleer(page, 'Storten')
  })

  test('PW-20e: eindafrekening na sluiten', async ({ page }) => {
    await maakTransactie(potje.id, deelnemer.id, 'betaling', 12.00, deviceId)
    await openOverzicht(page)
    await page.getByRole('button', { name: /Pot sluiten/i }).click()
    await page.getByRole('button', { name: /Ja, sluit de pot/i }).click()
    await expect(page.getByRole('heading', { name: 'Eindafrekening per deelnemer' })).toBeVisible({ timeout: 10000 })
    await controleer(page, 'Eindafrekening')
  })

  test('PW-20f: instellingen, profiel, open en gesloten potjes, niet gevonden', async ({ page }) => {
    await page.goto('/')
    await setAuthInBrowser(page, session)
    const schermen = [
      ['/instellingen', /Instellingen/i],
      ['/instellingen/profiel', /Profiel/i],
      ['/instellingen/open', /Open potjes/i],
      ['/instellingen/gesloten', /Gesloten potjes/i],
      ['/bestaat-niet', null],
    ]
    for (const [pad, kop] of schermen) {
      await page.goto(pad)
      if (kop) await expect(page.getByRole('heading', { name: kop }).first()).toBeVisible({ timeout: 8000 })
      else await page.waitForLoadState('networkidle')
      await controleer(page, pad)
    }
  })
})
