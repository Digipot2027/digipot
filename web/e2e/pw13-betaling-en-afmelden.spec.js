/**
 * e2e/pw13-betaling-en-afmelden.spec.js — PW-13: Betaling, storten en afmelden
 * TO 9.35: hernoemd (was pw13-undo-en-afmelden; undo bestaat sinds 2026-04 niet meer),
 * deelnemer heet Afmelder, vaste wachttijd vervangen door een verwachting, en elke
 * test controleert nu het saldo of de afgemeld-status i.p.v. alleen "geen crash".
 * Fase 4 update: identiteitsherkenning via auth.uid() / setAuthInBrowser().
 * PW-13b fix: service client voor afmelden; tweede deelnemer houdt het potje open. PW-13e: Bob zonder gedeelde userId.
 * PW-13b (TO 9.41): de update kan vallen tussen SUBSCRIBED en het moment dat de server
 * echt luistert; de app herlaadt daarom ook op het system-bericht 'postgres_changes ok'.
 * Bewust géén wachttijd in de test: die zou de app-fout verbergen.
 * PW-13d fix: deelnemer.id direct gebruiken i.p.v. device_id lookup.
 * 2026-04-26: undo verwijderd — PW-13a omgezet naar betaling-succes test.
 */

import { test, expect } from './fixtures.js'
import {
  maakSupabaseClient, maakTestPotje, maakDeelnemer, maakTransactie,
  setAuthInBrowser, verwijderTestPotje, nieuweTestDeviceId, maakServiceClient,
} from './helpers.js'

test.describe('PW-13: Afmelden', () => {
  let supabase, potje, deelnemer, session, deviceId

  test.beforeEach(async () => {
    supabase = maakSupabaseClient()
    deviceId = nieuweTestDeviceId()
    potje = await maakTestPotje(supabase, '[E2E] PW-13 Afmelden')
    const result = await maakDeelnemer(supabase, potje.id, 'Afmelder', deviceId, true)
    deelnemer = result.deelnemer
    session = result.session
  })

  test.afterEach(async () => {
    if (potje) await verwijderTestPotje(supabase, potje.id)
  })

  async function openOverzicht(page) {
    await page.goto('/')
    await setAuthInBrowser(page, session)
    await page.goto(`/potje/${potje.id}`)
    await expect(page.getByRole('cell', { name: /Afmelder.*jij|jij.*Afmelder/i })).toBeVisible({ timeout: 8000 })
  }

  test('PW-13a: betaling via modal → modal sluit en saldo bijgewerkt', async ({ page }) => {
    await maakTransactie(potje.id, deelnemer.id, 'storting', 50.00, deviceId)
    await openOverzicht(page)
    await page.getByRole('button', { name: /^Betaling$/i }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByLabel(/Betaald bedrag/i).fill('10')
    await page.getByRole('button', { name: /Bevestig/i }).click()
    await expect(page.getByRole('dialog')).not.toBeVisible({ timeout: 5000 })
    await expect(page.getByText('€ 40,00 in de pot')).toBeVisible({ timeout: 8000 })
    await expect(page.getByRole('cell', { name: '€ 10,00' })).toBeVisible()
    const body = await page.textContent('body')
    expect(body).not.toContain('row-level security')
  })

  test('PW-13b: storting → elders afgemeld → overzicht toont afgemeld, storten uit', async ({ page }) => {
    // Een tweede actieve deelnemer is nodig: afmelden van de laatste actieve
    // deelnemer sluit het potje via trigger (FO 6.16) en toont dan de Eindafrekening.
    await maakDeelnemer(supabase, potje.id, 'Blijver', nieuweTestDeviceId(), false)
    await maakTransactie(potje.id, deelnemer.id, 'storting', 20.00, deviceId)
    await openOverzicht(page)
    const service = maakServiceClient()
    await service.from('deelnemers')
      .update({ actief: false, afgemeld_op: new Date().toISOString() })
      .eq('id', deelnemer.id)
    // Realtime UPDATE op deelnemers → eigen deelnemer afgemeld.
    await expect(page.getByRole('button', { name: 'Al afgemeld' })).toBeVisible({ timeout: 15000 })
    await expect(page.getByRole('button', { name: /^Storten$/i })).toBeDisabled()
    await expect(page.getByText('Je hebt je afgemeld en kunt geen transacties meer invoeren.')).toBeVisible()
    const body = await page.textContent('body')
    expect(body).not.toContain('TypeError')
    expect(body).not.toContain('row-level security')
  })

  test('PW-13c: betaalknop is disabled als potsaldo = 0 (gedocumenteerd UI-gedrag)', async ({ page }) => {
    await openOverzicht(page)
    const betaalKnop = page.getByRole('button', { name: /^Betaling$/i })
    await expect(betaalKnop).toBeVisible({ timeout: 5000 })
    await expect(betaalKnop).toBeDisabled()
  })

  test('PW-13d: storting via stortenscherm → saldo zichtbaar op overzicht', async ({ page }) => {
    await maakTransactie(potje.id, deelnemer.id, 'storting', 20.00, deviceId)
    await maakTransactie(potje.id, deelnemer.id, 'betaling', 10.00, deviceId)
    await openOverzicht(page)

    await page.getByRole('button', { name: /^Storten$/i }).click()
    await expect(page).toHaveURL(new RegExp(`/storten`))
    await expect(page.getByRole('group', { name: 'Standaardbedragen' })).toBeVisible({ timeout: 5000 })
    await page.getByRole('group', { name: 'Standaardbedragen' }).getByRole('button').first().click()
    await page.getByRole('button', { name: /storten →$/ }).click()
    await expect(page).toHaveURL(new RegExp(`/potje/${potje.id}$`), { timeout: 8000 })
    // 20 − 10 + 5 (eerste snelkeuze)
    await expect(page.getByText('€ 15,00 in de pot')).toBeVisible({ timeout: 8000 })
  })

  test('PW-13e: twee deelnemers — beiden kunnen storten', async ({ page }) => {
    const deviceB = nieuweTestDeviceId()
    const resultB = await maakDeelnemer(supabase, potje.id, 'Bob', deviceB, false)
    await maakTransactie(potje.id, resultB.deelnemer.id, 'storting', 15.00, deviceB)
    await maakTransactie(potje.id, deelnemer.id, 'storting', 20.00, deviceId)
    await openOverzicht(page)

    await page.getByRole('button', { name: /^Storten$/i }).click()
    await expect(page).toHaveURL(new RegExp(`/storten`))
    await expect(page.getByRole('group', { name: 'Standaardbedragen' })).toBeVisible({ timeout: 5000 })
    await page.getByRole('group', { name: 'Standaardbedragen' }).getByRole('button').first().click()
    await page.getByRole('button', { name: /storten →$/ }).click()
    await expect(page).toHaveURL(new RegExp(`/potje/${potje.id}$`), { timeout: 8000 })
    // 15 + 20 + 5 (eerste snelkeuze)
    await expect(page.getByText('€ 40,00 in de pot')).toBeVisible({ timeout: 8000 })
  })
})
