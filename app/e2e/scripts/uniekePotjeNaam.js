// Maestro-script (GraalJS, geen Node): unieke potjesnaam per run.
// Prefix [APP-E2E]: app/e2e/opruimen.mjs ruimt deze potjes op. Bewust níet
// [E2E], zodat de teardown van de web-e2e een lopende app-run niet raakt.
output.potjeNaam = '[APP-E2E] ' + Date.now().toString(36)
