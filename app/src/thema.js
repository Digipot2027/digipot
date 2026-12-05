/**
 * Kleuren en maten — overgenomen uit web/src/index.css (:root), inclusief de
 * daar gedocumenteerde WCAG 1.4.3-contrastwaarden.
 */
export const kleuren = Object.freeze({
  // Merkkleur (traject 10): blauw, afgestemd op het app-icoon.
  accent: '#1d4ed8',       // wit op accent 6,7:1; accent op wit 6,7:1
  accentLicht: '#dbeafe',  // accent-tekst hierop 5,5:1
  accentRand: '#3b82f6',   // rand van snelkeuzeknoppen, 3,7:1 op wit (WCAG 1.4.11)
  // Groen blijft voor betekenis: geslaagd, "krijgt geld terug", open potje.
  groen: '#16a34a',        // knop-achtergrond met witte tekst (17pt+ semibold: groot-tekst-norm)
  groen700: '#15803d',     // 5.0:1 op wit — voor groene tekst en kleine knoptekst-achtergrond
  groenLicht: '#dcfce7',
  rood: '#dc2626',         // 4.8:1 wit op rood
  roodLicht: '#fee2e2',
  oranje700: '#c2410c',    // 4.7:1 op oranjeLicht
  oranjeLicht: '#fff7ed',
  oranjeRand: '#fed7aa',
  grijs50: '#f9fafb',
  grijs100: '#f3f4f6',
  grijs200: '#e5e7eb',
  grijs500: '#6b7280',     // 4.6:1 op wit — minimum voor informatieve tekst
  grijs600: '#4b5563',     // 7.4:1 op wit
  grijs900: '#111827',
  wit: '#ffffff',
  blauw: '#2563eb',
})

export const maten = Object.freeze({
  radius: 12,
  marge: 16,
  /** Minimale aanraakgrootte (WCAG 2.5.8 AA: 24; Apple HIG 44pt; Material 48dp). */
  aanraakMinimum: 48,
})
