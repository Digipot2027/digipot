import * as Sentry from '@sentry/react-native'
import { omgeving } from '../config/omgeving'

/**
 * Sentry-opties voor de app — zelfde uitgangspunten als web/src/main.jsx:
 * alleen buiten development, geen PII, 20% tracing.
 *
 * @param {string|undefined} dsn
 * @param {boolean} isDev
 */
export function bouwSentryOpties(dsn, isDev) {
  return {
    dsn,
    enabled: !isDev && Boolean(dsn),
    environment: isDev ? 'development' : 'production',
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    tracesSampleRate: 0.2,
  }
}

export function startSentry() {
  Sentry.init(bouwSentryOpties(omgeving.sentryDsn, __DEV__))
}
