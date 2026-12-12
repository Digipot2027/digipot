// Maestro-script (GraalJS, geen Node): speelt een tweede deelnemer ("Bea") op
// een ander toestel na, via de Supabase REST-API met een eigen anonieme sessie.
// Gebruikt alleen de publieke anon key — geen service-sleutel — en dus dezelfde
// RLS-regels als een echte gebruiker.
//
// Invoer (via `maestro test --env` en `runScript.env`):
//   SUPABASE_URL, SUPABASE_ANON_KEY  van Digipot-test
//   ACTIE                            'potje' | 'storten' | 'sluiten'
// Uitvoer (gedeeld tussen runScript-stappen in één flow):
//   output.potjeId, output.potjeNaam, output.beaToken, output.beaId
//
// Vangnet (securityreview M1): alleen Digipot-test. Moet gelijk blijven aan
// TEST_HOST in app/config/e2eOmgeving.js (test E2E-A7).
var TOEGESTANE_HOST = 'xmeekhevvgagbcxdkvuy.supabase.co'

var host = String(SUPABASE_URL).replace(/^https:\/\//i, '').replace(/\/.*$/, '').toLowerCase()
if (host !== TOEGESTANE_HOST) {
  throw new Error('Maestro-script draait alleen tegen Digipot-test, niet tegen ' + host)
}

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    var r = Math.floor(Math.random() * 16)
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

function vraag(methode, pad, body, token) {
  var antwoord = http.request(SUPABASE_URL + pad, {
    method: methode,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: 'Bearer ' + (token || SUPABASE_ANON_KEY),
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(body || {}),
  })
  if (antwoord.status >= 300) {
    throw new Error(methode + ' ' + pad + ' gaf ' + antwoord.status + ': ' + antwoord.body)
  }
  return antwoord.body ? json(antwoord.body) : null
}

function storting(bedrag) {
  vraag('POST', '/rest/v1/transacties', {
    potje_id: output.potjeId,
    deelnemer_id: output.beaId,
    type: 'storting',
    bedrag: bedrag,
    idempotency_key: uuid(),
  }, output.beaToken)
}

if (ACTIE === 'potje') {
  var sessie = vraag('POST', '/auth/v1/signup', { data: {} })
  output.beaToken = sessie.access_token
  output.potjeId = uuid()
  output.potjeNaam = '[APP-E2E] link ' + Date.now().toString(36)
  vraag('POST', '/rest/v1/potjes', { id: output.potjeId, naam: output.potjeNaam, valuta: 'EUR' }, output.beaToken)
  output.beaId = uuid()
  vraag('POST', '/rest/v1/deelnemers', {
    id: output.beaId, potje_id: output.potjeId, naam: 'Bea', user_id: sessie.user.id,
  }, output.beaToken)
  storting(20)
} else if (ACTIE === 'storten') {
  storting(5)
} else if (ACTIE === 'sluiten') {
  vraag('POST', '/rest/v1/rpc/sluit_potje', { p_potje_id: output.potjeId }, output.beaToken)
} else {
  throw new Error('Onbekende ACTIE: ' + ACTIE)
}
