import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'
import { ZICHTBAAR_LABEL } from '../src/utils/toegankelijkheid.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const bron = (pad) => readFileSync(resolve(__dirname, '../src', pad), 'utf8')

describe('ZICHTBAAR_LABEL — veldlabel niet dubbel voorgelezen (traject 15)', () => {
  it('TG-1: verbergt het label voor VoiceOver en TalkBack', () => {
    expect(ZICHTBAAR_LABEL).toEqual({
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
    })
    expect(Object.isFrozen(ZICHTBAAR_LABEL)).toBe(true)
  })

  it('TG-2: elk veldlabel met nativeID gebruikt ZICHTBAAR_LABEL en het veld heeft een eigen naam', () => {
    const bestanden = [
      'schermen/SchermAanmaken.jsx', 'schermen/SchermDeelnemer.jsx', 'schermen/SchermProfiel.jsx',
      'schermen/SchermStorten.jsx', 'sheets/SheetBetaling.jsx',
    ]
    for (const pad of bestanden) {
      const code = bron(pad)
      const labels = [...code.matchAll(/<Text[^>]*nativeID="(label-[a-z]+)"[^>]*>/g)]
      expect(labels.length, pad).toBeGreaterThan(0)
      for (const [tag, id] of labels) {
        expect(tag, `${pad} ${id}`).toContain('{...ZICHTBAAR_LABEL}')
        expect(code, `${pad} ${id}`).toContain(`accessibilityLabelledBy="${id}"`)
      }
      expect(code, pad).toMatch(/<TextInput[\s\S]*?accessibilityLabel=/)
    }
  })
})
