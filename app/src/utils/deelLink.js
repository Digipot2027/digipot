import { Platform, Share } from 'react-native'
import { bouwPotjeUrl } from '@digipot/shared/deelUrl'

/**
 * Deelt de link naar een potje via de native share sheet.
 *
 * Verschil met web: de app heeft geen window.location. De link wordt altijd
 * opgebouwd op het vaste productiedomein (https://digipotapp.nl/potje/<id>),
 * zodat genodigden zonder app in de webversie uitkomen. Daarom een extra
 * vierde parameter `potjeId`; de eerste drie zijn gelijk aan web.
 *
 * iOS: `url` apart meegeven (anders staat hij dubbel in sommige apps).
 * Android: kent geen `url`-veld; de link moet in `message`.
 *
 * @param {string}   potjeNaam
 * @param {Function} [onSucces] - aangeroepen met 'native' na delen
 * @param {Function} [onFout]   - aangeroepen bij een fout of ongeldig ID
 * @param {string}   potjeId    - UUID van het potje
 */
export async function deelLink(potjeNaam, onSucces, onFout, potjeId) {
  const url = bouwPotjeUrl(potjeId)
  if (!url) {
    onFout?.()
    return
  }

  const titel = `Digipot — ${potjeNaam}`
  const tekst = `Doe mee aan het potje "${potjeNaam}"`
  const inhoud = Platform.OS === 'ios'
    ? { message: tekst, url }
    : { title: titel, message: `${tekst}\n${url}` }

  try {
    const resultaat = await Share.share(inhoud, { subject: titel, dialogTitle: titel })
    // dismissedAction (alleen iOS) = gebruiker annuleerde: geen fout, geen melding
    if (resultaat?.action === Share.sharedAction) onSucces?.('native')
  } catch {
    onFout?.()
  }
}
