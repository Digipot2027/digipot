import { describe, it, expect } from 'vitest'
import publiekeConfig from '../config/publiekeConfig'

const { bouwPubliekeConfig } = publiekeConfig

function jwt(payload) {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
  return `${b64({ alg: 'HS256' })}.${b64(payload)}.handtekening`
}

const env = {
  VITE_SUPABASE_URL: 'https://abc.supabase.co',
  VITE_SUPABASE_ANON_KEY: jwt({ role: 'anon' }),
  SUPABASE_SERVICE_ROLE_KEY: jwt({ role: 'service_role' }),
  VITE_SENTRY_DSN: 'https://web@sentry',
  APP_SENTRY_DSN: 'https://app@sentry',
  VITE_POSTHOG_KEY: 'phc_x',
  VITE_POSTHOG_HOST: 'https://eu.i.posthog.com',
  CLOUDFLARE_API_TOKEN: 'geheim',
}

describe('bouwPubliekeConfig — alleen publieke waarden in de app-bundle', () => {
  it('neemt alleen de allowlist over', () => {
    expect(bouwPubliekeConfig(env)).toEqual({
      supabaseUrl: 'https://abc.supabase.co',
      supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY,
      sentryDsn: 'https://app@sentry',
      posthogKey: 'phc_x',
      posthogHost: 'https://eu.i.posthog.com',
    })
  })

  it('neemt de service_role-sleutel en andere geheimen nooit over', () => {
    const json = JSON.stringify(bouwPubliekeConfig(env))
    expect(json).not.toContain(env.SUPABASE_SERVICE_ROLE_KEY)
    expect(json).not.toContain('geheim')
  })

  it('weigert een service_role-JWT als anon key', () => {
    expect(() => bouwPubliekeConfig({ ...env, VITE_SUPABASE_ANON_KEY: env.SUPABASE_SERVICE_ROLE_KEY }))
      .toThrow(/geheime sleutel/)
  })

  it('weigert een sb_secret_-sleutel als anon key', () => {
    expect(() => bouwPubliekeConfig({ ...env, VITE_SUPABASE_ANON_KEY: 'sb_secret_abc' }))
      .toThrow(/geheime sleutel/)
  })

  it('accepteert een publishable key', () => {
    expect(bouwPubliekeConfig({ VITE_SUPABASE_ANON_KEY: 'sb_publishable_abc' }))
      .toEqual({ supabaseAnonKey: 'sb_publishable_abc' })
  })

  it('laat ontbrekende waarden weg', () => {
    expect(bouwPubliekeConfig({})).toEqual({})
  })

  it('gebruikt niet de Sentry-DSN van web', () => {
    expect(bouwPubliekeConfig({ VITE_SENTRY_DSN: 'x' })).toEqual({})
  })
})
