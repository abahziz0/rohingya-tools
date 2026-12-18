import { describe, expect, it } from 'vitest';
import { WORD_LIST, hanifiToLatin, latinToHanifi } from '../../../converter/transliterate';

// Rohingyalish → Hanifi conventions measured on Voice Collect sentences typed
// in Hanifi by readers (December 2026). See the header of transliterate.ts.
const H = (...cps: number[]) => String.fromCodePoint(...cps);
const A = 0x10d00, BA = 0x10d01, TA = 0x10d03, RA = 0x10d0c, SA = 0x10d0f, SHA = 0x10d10, KA = 0x10d11, GA = 0x10d12;
const MA = 0x10d14, WA = 0x10d16, KINNA_WA = 0x10d17, YA = 0x10d18, KINNA_YA = 0x10d19;
const VA = 0x10d1d, VI = 0x10d1e, VU = 0x10d1f, VE = 0x10d20, VO = 0x10d21;
const SAKIN = 0x10d22, NA_KHONNA = 0x10d23, HARBAHAY = 0x10d24, TAHALA = 0x10d25, TASSI = 0x10d27;

const listed = new Set(WORD_LIST.split('\n').filter(Boolean).map(line => line.split(' ')[0]));
const rule = (latin: string) => {
  expect(listed.has(latin), `${latin} is in WORD_LIST, so it does not test the letter rules`).toBe(false);
  return latinToHanifi(latin).output;
};

describe('Rohingyalish → Hanifi letter rules', () => {
  it('adds sakin after a word-final t, s, ch, f, th, d, b, p or l', () => {
    expect(rule('kitab')).toBe(H(KA, VI, TA, VA, BA, SAKIN));
    expect(rule('bas')).toBe(H(BA, VA, SA, SAKIN));
    expect(rule('bat-bas')).toBe(H(BA, VA, TA, SAKIN) + '-' + H(BA, VA, SA, SAKIN));
  });

  it('does not add sakin after r, n, m or k, or inside a word', () => {
    expect(rule('gór')).toBe(H(GA, VO, HARBAHAY, RA));
    expect(rule('kam')).toBe(H(KA, VA, MA));
    expect(rule('bata')).toBe(H(BA, VA, TA, VA));
  });

  it('writes a plain "a" after another vowel as the bare letter A', () => {
    expect(rule('keam')).toBe(H(KA, VE, A, MA));
    expect(rule('kuñar')).toBe(H(KA, VU, NA_KHONNA, A, RA));
    expect(rule('kaam')).toBe(H(KA, VA, TAHALA, MA)); // a long "aa" keeps tahala
  });

  it('writes w after a consonant as kinna wa', () => {
    expect(rule('ugwa')).toBe(H(A, VU, GA, KINNA_WA, VA));
    expect(rule('awa')).toBe(H(A, VA, WA, VA));
  });

  it('writes y between a vowel and a consonant, or a consonant and a vowel, as kinna ya', () => {
    expect(rule('boyta')).toBe(H(BA, VO, KINNA_YA, TA, VA));
    expect(rule('gya')).toBe(H(GA, KINNA_YA, VA));
    expect(rule('baya')).toBe(H(BA, VA, YA, VA));
    expect(rule('boy')).toBe(H(BA, VO, YA));
  });

  it('writes a doubled two-letter consonant as one letter + tassi', () => {
    expect(rule('achchi')).toBe(H(A, VA, SHA, TASSI, VI));
    expect(rule('akka')).toBe(H(A, VA, KA, TASSI, VA));
  });

  it('reads every rule example back to the same Rohingyalish', () => {
    for (const w of ['kitab', 'bat-bas', 'gór', 'keam', 'kuñar', 'ugwa', 'boyta', 'gya', 'achchi']) {
      expect(hanifiToLatin(latinToHanifi(w).output).output).toBe(w);
    }
  });
});

describe('WORD_LIST', () => {
  const entries = WORD_LIST.split('\n').filter(Boolean).map(line => line.split(' '));

  it('has one word and one Hanifi spelling per line', () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries) {
      expect(e.length, e.join(' ')).toBe(2);
      expect(e[0]).toMatch(/^[\p{L}\p{M}]+$/u);
      expect(e[1]).toMatch(/^[\u{10D00}-\u{10D27}]+$/u);
    }
    expect(new Set(entries.map(e => e[0])).size).toBe(entries.length);
  });

  it('is used for listed words, inside sentences too', () => {
    for (const [latin, hanifi] of entries) expect(latinToHanifi(latin).output).toBe(hanifi);
    const [latin, hanifi] = entries[0];
    expect(latinToHanifi(`kitab ${latin}.`).output).toBe(`${H(KA, VI, TA, VA, BA, SAKIN)} ${hanifi}.`);
  });

  it('only lists spellings that read back to the same word', () => {
    for (const [latin, hanifi] of entries) expect(hanifiToLatin(hanifi).output).toBe(latin);
  });
});
