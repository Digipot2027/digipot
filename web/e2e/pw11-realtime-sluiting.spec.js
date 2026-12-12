/**
 * e2e/pw11-realtime-sluiting.spec.js — PW-11: Realtime sluiting
 * Fase 4 update: identiteitsherkenning via auth.uid() / setAuthInBrowser().
 * Traject 12: sluiten als testopzet via de service-client (anon mag geen UPDATE meer).
 * TO 9.35: PW-11a/c controleren de eindafrekening op bedragen (was: elke pagina met
 * "€" of "gesloten" slaagde); PW-11d verwacht deterministisch de terugverwijzing.
 */

import { test, expect } from './fixtures.js'
import {
  maakSupabaseClient, maakTestPotje, maakDeelnemer, maakTransactie,
  setAuthInBrowser, verwijderTestPotje, nieuweTestDeviceId, maakServiceClient,
} from './helpers.js'

/**
 * Sluit het potje buiten de browser om ("een ander toestel sluit").
 * Traject 12: anon heeft geen UPDATE meer op potjes; dit is testopzet, dus via
 * de service-client. Sluiten door een deelnemer zelf test PW-11c via de UI.
 */
async function sluitViaDatabaseVoor(potjeId, deelnemerId) {
  const { error } = await maakServiceClient().from('potjes')
    .update({ status: 'gesloten', gesloten_op: new Date().toISOString(), gesloten_door: deelnemerId })
    .eq('id', potjeId)
  if (error) throw new Error(`sluiten (testopzet) mislukt: ${error.message}`)
}

test.describe('PW-11: Realtime sluiting', () => {
  let supabase, potje, deelnemer, session, deviceId

  test.beforeEach(async () => {
    supabase = maakSupabaseClient()
    deviceId = nieuweTestDeviceId()
    potje = await maakTestPotje(supabase, '[E2E] PW-11 Sluiting')
    const result = await maakDeelnemer(supabase, potje.id, 'Sluiter', deviceId)
    deelnemer = result.deelnemer
    session = result.session
    await maakTransactie(potje.id, deelnemer.id, 'storting', 30.00, deviceId)
  })

  test.afterEach(async () => {
    if (potje) await verwijderTestPotje(supabase, potje.id)
  })

  async function openOverzicht(page) {
    await page.goto('/')
    await setAuthInBrowser(page, session)
    await page.goto(`/potje/${potje.id}`)
    await expect(page.getByRole('cell', { name: /Sluiter.*jij|jij.*Sluiter/i })).toBeVisible({ timeout: 8000 })
  }

  test('PW-11a: potje gesloten via DB terwijl op overzicht → eindafrekeningscherm verschijnt', async ({ page }) => {
    await openOverzicht(page)
    await sluitViaDatabaseVoor(potje.id, deelnemer.id)
    // Eén deelnemer, € 30 gestort, niets uitgegeven → verrekening € 0, niets te vereffenen.
    await expect(page.getByRole('heading', { name: 'Eindafrekening per deelnemer' })).toBeVisible({ timeout: 12000 })
    await expect(page.getByText(/^Gesloten op .* door Sluiter om /)).toBeVisible()
    await expect(page.locator('.eindafrekening-saldo-rij').first()).toContainText('€ 30,00')
    await expect(page.locator('.ea-deelnemer__bedrag')).toHaveText('+€ 0,00')
    await expect(page.getByText('Alles vereffend')).toBeVisible()
    await expect(page.getByRole('button', { name: /Pot sluiten/i })).toHaveCount(0)
    const body = await page.textContent('body')
    expect(body).not.toContain('row-level security')
  })

  test('PW-11b: potje sluit terwijl op stortenscherm → storten niet meer mogelijk', async ({ page }) => {
    // Traject 12: tot nu toe sloot deze test het potje niet echt (anon-client zonder
    // sessie → UPDATE raakte 0 rijen). Nu sluit het wel, en het stortenscherm
    // reageert via realtime: de snelknoppen verdwijnen of de pagina gaat weg van
    // /storten. Wat telt: er komt geen storting meer bij.
    await page.goto('/')
    await setAuthInBrowser(page, session)
    await page.goto(`/potje/${potje.id}/storten`)
    await expect(page.getByRole('group', { name: 'Standaardbedragen' })).toBeVisible({ timeout: 8000 })

    await sluitViaDatabaseVoor(potje.id, deelnemer.id)

    // Realtime: binnen 12 s weg van /storten óf geen snelknoppen meer
    await expect.poll(async () => {
      if (!page.url().includes('/storten')) return 'weg'
      const zichtbaar = await page.getByRole('button', { name: '€ 10,00' }).isVisible().catch(() => false)
      return zichtbaar ? 'nog-open' : 'geblokkeerd'
    }, { timeout: 12000 }).not.toBe('nog-open')

    const body = await page.textContent('body')
    expect(body).not.toContain('row-level security')

    const { count } = await maakServiceClient().from('transacties')
      .select('id', { count: 'exact', head: true })
      .eq('potje_id', potje.id).eq('type', 'storting')
    expect(count).toBe(1) // alleen de storting uit beforeEach
  })

  test('PW-11c: handmatig sluiten via UI → eindafrekening met juiste bedragen en vereffening', async ({ page }) => {
    // Sluiter stort 30 (beforeEach) en betaalt 30; Tweede stort 20. Uitgegeven 30 van 50,
    // factor 0,6 → Sluiter netto 18, betaald 30 → +12; Tweede netto 12 → −12.
    const tweede = await maakDeelnemer(supabase, potje.id, 'Tweede', nieuweTestDeviceId(), false)
    await maakTransactie(potje.id, tweede.deelnemer.id, 'storting', 20.00, deviceId)
    await maakTransactie(potje.id, deelnemer.id, 'betaling', 30.00, deviceId)
    await openOverzicht(page)
    const sluitKnop = page.getByRole('button', { name: /Pot sluiten/i })
    await expect(sluitKnop).toBeEnabled({ timeout: 8000 })
    await sluitKnop.click()
    await expect(page.getByRole('heading', { name: /Pot sluiten/i })).toBeVisible({ timeout: 5000 })
    await page.getByRole('button', { name: /Ja, sluit de pot/i }).click()
    await expect(page.getByRole('heading', { name: 'Eindafrekening per deelnemer' })).toBeVisible({ timeout: 10000 })
    const rijen = page.locator('.eindafrekening-saldo-rij')
    await expect(rijen.nth(0)).toContainText('€ 50,00')
    await expect(rijen.nth(1)).toContainText('€ 30,00')
    const blok = naam => page.locator('.ea-deelnemer').filter({ has: page.locator('.ea-deelnemer__naam', { hasText: naam }) })
    await expect(blok('Sluiter').locator('.ea-deelnemer__bedrag')).toHaveText('+€ 12,00')
    await expect(blok('Sluiter')).toContainText('Ontvangt geld terug')
    await expect(blok('Tweede').locator('.ea-deelnemer__bedrag')).toHaveText('-€ 12,00')
    await expect(blok('Tweede')).toContainText('Moet bijbetalen')
    await expect(page.getByText('Eén overboeking om alles te vereffenen')).toBeVisible()
    await expect(page.locator('.vereffening-rij__namen')).toHaveText('Tweede→Sluiter')
    await expect(page.locator('.vereffening-rij__bedrag')).toHaveText('€ 12,00')
  })

  test('PW-11d: stortenpagina bij gesloten potje → terug naar Eindafrekening, geen storting', async ({ page }) => {
    await sluitViaDatabaseVoor(potje.id, deelnemer.id)

    await page.goto('/')
    await setAuthInBrowser(page, session)
    await page.goto(`/potje/${potje.id}/storten`)

    // PaginaStorten stuurt na laden bij een gesloten potje direct terug (TO 9.33, ST-10).
    await expect(page).toHaveURL(new RegExp(`/potje/${potje.id}$`), { timeout: 10000 })
    await expect(page.getByRole('heading', { name: 'Eindafrekening per deelnemer' })).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('group', { name: 'Standaardbedragen' })).toHaveCount(0)

    const { count } = await maakServiceClient().from('transacties')
      .select('id', { count: 'exact', head: true })
      .eq('potje_id', potje.id).eq('type', 'storting')
    expect(count).toBe(1)
    const body = await page.textContent('body')
    expect(body).not.toContain('row-level security')
  })
})
