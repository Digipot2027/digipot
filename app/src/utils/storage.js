import * as SecureStore from 'expo-secure-store'

/**
 * Opslaglaag van de app — vervangt web/src/utils/storage.js (localStorage).
 *
 * Alles staat in de iOS Keychain / Android Keystore via expo-secure-store,
 * met toegankelijkheid "na eerste ontgrendeling, alleen dit apparaat": niet
 * mee in iCloud-sleutelhanger of back-ups naar een ander toestel.
 *
 * API (identiek aan web):
 *   getItem(key)        → string | null   (synchroon)
 *   setItem(key, value) → void            (synchroon)
 *   removeItem(key)     → void            (synchroon)
 *
 * Daarnaast `sessieOpslag`: een asynchrone adapter voor de Supabase-sessie.
 * Een sessie (JWT + refresh token + user) is groter dan SecureStore per waarde
 * betrouwbaar opslaat (~2 KB), dus die wordt in delen opgeslagen.
 *
 * Sleutels mogen alleen [A-Za-z0-9._-] bevatten (eis van SecureStore).
 *
 * @module storage
 */

export const OPSLAG_OPTIES = Object.freeze({
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
})

/** Maximale lengte per opgeslagen deel (ruim onder de ~2 KB-grens). */
export const DEEL_GROOTTE = 1800

/** Bovengrens aantal delen — voorkomt dat een corrupte teller duizenden reads triggert. */
export const MAX_DELEN = 20

export function getItem(key) {
  try {
    return SecureStore.getItem(key, OPSLAG_OPTIES)
  } catch (e) {
    console.error(`[storage] getItem("${key}") mislukt:`, e)
    return null
  }
}

export function setItem(key, value) {
  try {
    SecureStore.setItem(key, String(value), OPSLAG_OPTIES)
  } catch (e) {
    console.error(`[storage] setItem("${key}") mislukt:`, e)
  }
}

export function removeItem(key) {
  try {
    SecureStore.deleteItemAsync(key, OPSLAG_OPTIES).catch(e =>
      console.error(`[storage] removeItem("${key}") mislukt:`, e)
    )
  } catch (e) {
    console.error(`[storage] removeItem("${key}") mislukt:`, e)
  }
}

// ── Supabase-sessie (asynchroon, in delen) ──────────────────────────────────
//
// Opbouw per sleutel:
//   <key>.meta      → JSON { g, n }: generatie (0/1) en aantal delen
//   <key>.<g>.<i>   → deel i van generatie g
//
// Schrijven gebeurt naar de andere generatie; pas als alle delen er staan wordt
// <key>.meta in één schrijfactie omgezet. Een crash halverwege laat dus altijd
// een complete, leesbare sessie achter (de oude of de nieuwe) — nooit een mengsel.
// Dat is belangrijk: een kapotte sessie betekent een nieuwe anonieme gebruiker,
// en daarmee raakt de app de koppeling met de eigen deelnemer in open potjes kwijt.

const metaSleutel = key => `${key}.meta`
const deelSleutel = (key, g, i) => `${key}.${g}.${i}`

async function leesMeta(key) {
  const ruw = await SecureStore.getItemAsync(metaSleutel(key), OPSLAG_OPTIES)
  if (ruw === null) return null
  try {
    const { g, n } = JSON.parse(ruw)
    const geldig = (g === 0 || g === 1) && Number.isInteger(n) && n >= 1 && n <= MAX_DELEN
    return geldig ? { g, n } : null
  } catch {
    return null
  }
}

function splits(waarde) {
  const delen = []
  for (let i = 0; i < waarde.length; i += DEEL_GROOTTE) {
    delen.push(waarde.slice(i, i + DEEL_GROOTTE))
  }
  return delen.length ? delen : ['']
}

async function verwijderGeneratie(key, g, n) {
  for (let i = 0; i < n; i++) {
    await SecureStore.deleteItemAsync(deelSleutel(key, g, i), OPSLAG_OPTIES)
  }
}

/**
 * Storage-adapter voor supabase-js (auth.storage).
 * Fouten worden gelogd en nooit doorgegooid: zonder sessie maakt de app
 * gewoon een nieuwe anonieme sessie aan.
 */
export const sessieOpslag = {
  async getItem(key) {
    try {
      const meta = await leesMeta(key)
      if (!meta) return null
      const delen = await Promise.all(
        Array.from({ length: meta.n }, (_, i) =>
          SecureStore.getItemAsync(deelSleutel(key, meta.g, i), OPSLAG_OPTIES))
      )
      if (delen.some(d => d === null)) return null
      return delen.join('')
    } catch (e) {
      console.error(`[storage] sessie lezen mislukt:`, e)
      return null
    }
  },

  async setItem(key, value) {
    try {
      const delen = splits(String(value))
      if (delen.length > MAX_DELEN) throw new Error('Sessie te groot om op te slaan')
      const oud = await leesMeta(key)
      const g = oud?.g === 0 ? 1 : 0
      // Eventuele restanten van een eerder afgebroken schrijfactie in deze generatie
      await verwijderGeneratie(key, g, MAX_DELEN)
      await Promise.all(delen.map((d, i) =>
        SecureStore.setItemAsync(deelSleutel(key, g, i), d, OPSLAG_OPTIES)))
      await SecureStore.setItemAsync(metaSleutel(key), JSON.stringify({ g, n: delen.length }), OPSLAG_OPTIES)
      if (oud) await verwijderGeneratie(key, oud.g, oud.n)
    } catch (e) {
      console.error(`[storage] sessie opslaan mislukt:`, e)
    }
  },

  async removeItem(key) {
    try {
      const meta = await leesMeta(key)
      await SecureStore.deleteItemAsync(metaSleutel(key), OPSLAG_OPTIES)
      if (meta) await verwijderGeneratie(key, meta.g, meta.n)
    } catch (e) {
      console.error(`[storage] sessie verwijderen mislukt:`, e)
    }
  },
}
