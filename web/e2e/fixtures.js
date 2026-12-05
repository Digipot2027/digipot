/**
 * e2e/fixtures.js — gedeelde Playwright-fixtures voor alle specs.
 *
 * H3 (2026-12-05): elke test opende '/' zonder sessie, waarna de app via
 * signInAnonymously een nieuwe anonieme gebruiker aanmaakte (~80 per run).
 * In de Supabase-logs vielen daarop Auth-verbindingsfouten samen met de
 * wisselende time-outs. Tests die een sessie nodig hebben, zetten die zelf via
 * setAuthInBrowser() (gedeelde testgebruiker). Daarom blokkeren we hier de
 * anonieme aanmelding (POST /auth/v1/signup): de app vangt dat netjes op
 * (bootstrapAnonAuth is niet-fataal) en Supabase Auth wordt niet meer belast.
 *
 * Contexten die een test zelf opent met browser.newContext() vallen hier
 * buiten; dat zijn er maar enkele (PW-12).
 */
import { test as basis, expect } from '@playwright/test'

export const test = basis.extend({
  context: async ({ context }, use) => {
    await context.route('**/auth/v1/signup**', route => route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ code: 503, msg: 'e2e: anonieme aanmelding uitgeschakeld (H3)' }),
    }))
    await use(context)
  },
})

export { expect }
