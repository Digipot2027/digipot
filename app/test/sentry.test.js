import { describe, it, expect, vi } from 'vitest'

vi.mock('@sentry/react-native', () => ({ init: vi.fn() }))
vi.mock('../src/config/omgeving', () => ({ omgeving: { sentryDsn: 'https://k@o.ingest.de.sentry.io/1' } }))

const { bouwSentryOpties, startSentry } = await import('../src/utils/sentry')
const Sentry = await import('@sentry/react-native')

describe('bouwSentryOpties', () => {
  it('is uit in development', () => {
    expect(bouwSentryOpties('dsn', true).enabled).toBe(false)
  })
  it('is uit zonder DSN', () => {
    expect(bouwSentryOpties(undefined, false).enabled).toBe(false)
  })
  it('is aan in productie met DSN', () => {
    expect(bouwSentryOpties('dsn', false).enabled).toBe(true)
  })
  it('stuurt geen PII, schermafbeeldingen of view-hiërarchie mee', () => {
    const o = bouwSentryOpties('dsn', false)
    expect(o.sendDefaultPii).toBe(false)
    expect(o.attachScreenshot).toBe(false)
    expect(o.attachViewHierarchy).toBe(false)
  })
  it('startSentry gebruikt de DSN uit de omgeving', () => {
    startSentry()
    expect(Sentry.init).toHaveBeenCalledWith(expect.objectContaining({ dsn: 'https://k@o.ingest.de.sentry.io/1' }))
  })
})
