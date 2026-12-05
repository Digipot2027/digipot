import { randomUUID } from 'expo-crypto'
import { DEVICE_ID_KEY, UUID_V4_PATROON } from '@digipot/shared/constants'
import { getItem, setItem } from './storage'

/**
 * Levert het device-ID van dit toestel (equivalent van web useDeviceId).
 *
 * - Leest de UUID uit de Keychain/Keystore (`digipot_device_id`).
 * - Valideert tegen UUID_V4_PATROON (SEC-M1); ongeldig → nieuw UUID.
 * - expo-crypto, omdat crypto.randomUUID niet gegarandeerd bestaat in Hermes.
 *
 * Nog door geen scherm gebruikt: nodig voor Open/Gesloten potjes (S2/S3).
 *
 * @returns {string} UUID v4
 */
export function haalDeviceId() {
  const opgeslagen = getItem(DEVICE_ID_KEY)
  if (opgeslagen && UUID_V4_PATROON.test(opgeslagen)) return opgeslagen
  const nieuw = randomUUID()
  setItem(DEVICE_ID_KEY, nieuw)
  return nieuw
}
