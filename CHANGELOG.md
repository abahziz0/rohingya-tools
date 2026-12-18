# Changelog

## Unreleased

- Rohingyalish → Hanifi now follows how Voice Collect readers type Hanifi,
  measured on 2,782 of their sentences: sakin after a word-final t, s, ch, f,
  th, d, b, p or l; the bare letter A for a plain "a" after another vowel;
  kinna wa after a consonant; kinna ya between a vowel and a consonant or a
  consonant and a vowel; tassi on doubled two-letter consonants (chch, thth).
- New word list (`WORD_LIST` in `converter/transliterate.ts`, 444 words) for
  words the readers spell differently from the letter rules. Words only, no
  sentences or personal data.
- On those sentences, words wrong in Rohingyalish → Hanifi went from 33% to
  15% with the rules alone, and to 9% with a word list learned from 80% of the
  sentences, scored on the other 20%.
- Hanifi → Rohingyalish is unchanged.

## 0.1.0 — 2026-10-02

- Initial standalone open-source release of the Hanifi Rohingya ↔ Rohingyalish
  converter and Rohingya Reader Chrome extension.
- Shared conversion engine with JavaScript builds and TypeScript declarations.
- Local font assets, MIT code license, and preserved OFL font notices.
- Independent build, unit checks, local browser fixtures, and extension package
  verification.

The extension's runtime conversion behavior and version remain 0.1.0. Build
paths and development tooling were adapted for this standalone repository.
