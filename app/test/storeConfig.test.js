import { describe, it, expect, beforeAll } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

let cfg
beforeAll(() => {
  process.env.VITE_SUPABASE_URL = 'https://x.supabase.co'
  process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_test'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'GEHEIM'
  cfg = require('../app.config.js')({ config: {} })
})

describe('app.config — store-eisen', () => {
  it('bundle ID en package zijn nl.digipotapp.app', () => {
    expect(cfg.ios.bundleIdentifier).toBe('nl.digipotapp.app')
    expect(cfg.android.package).toBe('nl.digipotapp.app')
  })
  it('heeft een icoon, Android-icoon en splash', () => {
    expect(cfg.icon).toBe('./assets/icon.png')
    expect(cfg.android.adaptiveIcon.foregroundImage).toBe('./assets/adaptive-icon.png')
    expect(cfg.plugins.find(p => Array.isArray(p) && p[0] === 'expo-splash-screen')[1].image).toBe('./assets/splash-icon.png')
  })
  it('vraagt geen Face ID-toestemming (geen biometrie in gebruik)', () => {
    expect(cfg.plugins).toContainEqual(['expo-secure-store', { faceIDPermission: false }])
  })
  it('meldt alleen vrijgestelde versleuteling (standaard-HTTPS)', () => {
    expect(cfg.ios.infoPlist.ITSAppUsesNonExemptEncryption).toBe(false)
  })
  it('universal links en App Links alleen voor /potje/ op digipotapp.nl', () => {
    expect(cfg.ios.associatedDomains).toEqual(['applinks:digipotapp.nl'])
    expect(cfg.android.intentFilters[0]).toMatchObject({
      autoVerify: true,
      data: [{ scheme: 'https', host: 'digipotapp.nl', pathPrefix: '/potje/' }],
    })
  })
  it('Sentry-plugin wijst naar het EU-project digipot-app', () => {
    expect(cfg.plugins).toContainEqual(['@sentry/react-native/expo', { organization: 'beekelaar', project: 'digipot-app', url: 'https://de.sentry.io/' }])
  })
  it('blokkeert ongebruikte Android-permissies', () => {
    expect(cfg.android.blockedPermissions).toEqual(expect.arrayContaining([
      'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE', 'android.permission.SYSTEM_ALERT_WINDOW',
    ]))
  })
  it('is gekoppeld aan EAS-project @beekelaar/digipot, ook zonder omgevingsvariabele', () => {
    expect(cfg.owner).toBe('beekelaar')
    expect(cfg.slug).toBe('digipot')
    expect(cfg.extra.eas.projectId).toBe('5c71b738-8db5-4def-816c-bea8f630dacf')
  })
  it('neemt de service_role-sleutel niet op', () => {
    expect(JSON.stringify(cfg)).not.toContain('GEHEIM')
  })
})

describe('privacy manifest', () => {
  const pm = () => cfg.ios.privacyManifests
  const geldigeDoelen = new Set([
    'NSPrivacyCollectedDataTypePurposeAppFunctionality',
    'NSPrivacyCollectedDataTypePurposeAnalytics',
  ])
  it('geen tracking, geen trackingdomeinen', () => {
    expect(pm().NSPrivacyTracking).toBe(false)
    expect(pm().NSPrivacyTrackingDomains).toEqual([])
    expect(pm().NSPrivacyCollectedDataTypes.every(d => d.NSPrivacyCollectedDataTypeTracking === false)).toBe(true)
  })
  it('elk gegevenstype heeft een geldig doel', () => {
    for (const d of pm().NSPrivacyCollectedDataTypes) {
      expect(d.NSPrivacyCollectedDataType).toMatch(/^NSPrivacyCollectedDataType[A-Z]/)
      expect(d.NSPrivacyCollectedDataTypePurposes.length).toBeGreaterThan(0)
      d.NSPrivacyCollectedDataTypePurposes.forEach(p => expect(geldigeDoelen.has(p)).toBe(true))
    }
  })
  it('verantwoordt de required-reason-API\'s van React Native', () => {
    const typen = pm().NSPrivacyAccessedAPITypes.map(t => t.NSPrivacyAccessedAPIType)
    expect(typen).toEqual(expect.arrayContaining([
      'NSPrivacyAccessedAPICategoryUserDefaults', 'NSPrivacyAccessedAPICategoryFileTimestamp',
      'NSPrivacyAccessedAPICategorySystemBootTime', 'NSPrivacyAccessedAPICategoryDiskSpace',
    ]))
    pm().NSPrivacyAccessedAPITypes.forEach(t => expect(t.NSPrivacyAccessedAPITypeReasons.length).toBeGreaterThan(0))
  })
  it('declareert naam, gebruikers-ID, bedragen, crash/prestatie en productinteractie', () => {
    const typen = pm().NSPrivacyCollectedDataTypes.map(d => d.NSPrivacyCollectedDataType)
    expect(typen).toEqual([
      'NSPrivacyCollectedDataTypeName', 'NSPrivacyCollectedDataTypeUserID', 'NSPrivacyCollectedDataTypeOtherFinancialInfo',
      'NSPrivacyCollectedDataTypeCrashData', 'NSPrivacyCollectedDataTypePerformanceData', 'NSPrivacyCollectedDataTypeProductInteraction',
    ])
  })
})

describe('eas.json — iOS-submit', () => {
  const eas = require('../eas.json')
  const ios = () => eas.submit.production.ios

  it('gebruikt het Apple-team van Capica B.V.', () => {
    expect(ios().appleTeamId).toBe('J6P3R2FVUJ')
    expect(ios().appleTeamId).toMatch(/^[A-Z0-9]{10}$/)
  })
  it('verwijst naar het app-record Digipot in App Store Connect', () => {
    expect(ios().ascAppId).toBe('6846003044')
    expect(ios().ascAppId).toMatch(/^\d{9,10}$/)
  })
  it('zet geen App Store Connect API-sleutelvelden vast (EAS vraagt erom of gebruikt de opgeslagen sleutel)', () => {
    // Lege $VAR-verwijzingen laten `eas submit` falen ("is not allowed to be empty").
    expect(ios()).not.toHaveProperty('ascApiKeyPath')
    expect(ios()).not.toHaveProperty('ascApiKeyIssuerId')
    expect(ios()).not.toHaveProperty('ascApiKeyId')
  })
  it('bevat geen sleutelmateriaal', () => {
    expect(JSON.stringify(eas)).not.toMatch(/BEGIN PRIVATE KEY|\.p8"/)
  })
})
