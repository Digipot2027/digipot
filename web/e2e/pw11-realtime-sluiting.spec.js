/**
 * e2e/pw11-realtime-sluiting.spec.js — PW-11: Realtime sluiting
 * Fase 4 update: identiteitsherkenning via auth.uid() / setAuthInBrowser().
 * Traject 12: sluiten als testopzet via de service-client (anon mag geen UPDATE meer).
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
    await expect(page.getByText(/verrekening|bijbetalen|ontvangt|Eindafrekening|afsluiten/i).first()).toBeVisible({ timeout: 12000 })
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

  test('PW-11c: handmatig sluiten via UI → eindafrekeningscherm met verrekeningsdata', async ({ page }) => {
    await openOverzicht(page)
    const sluitKnop = page.getByRole('button', { name: /Pot sluiten/i })
    await expect(sluitKnop).toBeEnabled({ timeout: 8000 })
    await sluitKnop.click()
    await expect(page.getByRole('heading', { name: /Pot sluiten/i })).toBeVisible({ timeout: 5000 })
    await page.getByRole('button', { name: /Ja, sluit de pot/i }).click()
    await expect(page.getByText(/verrekening|bijbetalen|ontvangt|Eindafrekening|gesloten/i).first()).toBeVisible({ timeout: 10000 })
    const body = await page.textContent('body')
    expect(body).toMatch(/€|verrekening|bijbetalen|ontvangt|gesloten/i)
  })

  test('PW-11d: stortenpagina bij gesloten potje → storten geblokkeerd', async ({ page }) => {
    await sluitViaDatabaseVoor(potje.id, deelnemer.id)

    await page.goto('/')
    await setAuthInBrowser(page, session)
    await page.goto(`/potje/${potje.id}/storten`)

    await Promise.race([
      page.waitForURL(url => !url.href.includes('/storten'), { timeout: 10000 }),
      page.locator('.subtitel').filter({ hasText: /PW-11/ }).waitFor({ state: 'visible', timeout: 10000 }),
    ]).catch(() => {})

    const urlNaLaden = page.url()
    if (!urlNaLaden.includes('/storten')) {
      expect(urlNaLaden).not.toContain('/storten')
    } else {
      const redirectGekomen = await page.waitForURL(url => !url.href.includes('/storten'), { timeout: 3000 }).then(() => true).catch(() => false)
      if (redirectGekomen) {
        expect(page.url()).not.toContain('/storten')
      } else {
        const snelknop = page.getByRole('group', { name: 'Standaardbedragen' }).getByRole('button').first()
        await snelknop.click()
        await page.getByRole('button', { name: 'Storten →' }).click()
        await Promise.race([
          page.waitForSelector('.fout-tekst', { timeout: 8000 }),
          page.waitForURL(urlObj => !urlObj.href.includes('/storten'), { timeout: 8000 }),
        ])
        const url = page.url()
        const body = await page.textContent('body')
        expect(body.includes('gesloten') || body.includes('fout') || body.includes('mislukt') || !url.includes('/storten')).toBe(true)
      }
    }
    const body = await page.textContent('body')
    expect(body).not.toContain('row-level security')
  })
})
