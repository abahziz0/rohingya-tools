/**
 * Rule-based Rohingyalish (Latin) ↔ Hanifi Rohingya transliteration.
 *
 * This is a beta, approximate engine: Hanifi is a true alphabet, so the
 * letter-level mapping is sound, but tone marking conventions vary between
 * writers. Conventions used here:
 *   - acute vowel (á í ú é ó)  ↔ vowel + SIGN HARBAHAY (U+10D24)
 *   - doubled vowel (aa ii …)  ↔ vowel + SIGN TAHALA (U+10D25)
 *   - doubled consonant (kk …) ↔ consonant + SIGN TASSI (U+10D27)
 *   - ñ (nasalisation)         ↔ MARK NA KHONNA (U+10D23)
 *   - word-initial vowels are written with the carrier LETTER A (U+10D00)
 *
 * Rohingyalish → Hanifi also follows these conventions, measured on 2,782
 * sentences typed in Hanifi by Voice Collect readers (December 2026):
 *   - SAKIN (U+10D22) after a word-final t, s, ch, f, th, d, b, p or l
 *   - a plain "a" straight after another vowel (or vowel + ñ) is the bare
 *     LETTER A (foayla, keam, añar)
 *   - w after a consonant is KINNA WA (U+10D17); y between a vowel and a
 *     consonant, or between a consonant and a vowel, is KINNA YA (U+10D19)
 *   - a doubled two-letter consonant (chch, thth) is one letter + TASSI
 *   - words in WORD_LIST (bottom of this file) use the spelling the readers
 *     agreed on, instead of the letter rules
 * Unknown characters pass through unchanged and are reported as warnings.
 */

const L = {
  A: '\u{10D00}', BA: '\u{10D01}', PA: '\u{10D02}', TA: '\u{10D03}', TTA: '\u{10D04}',
  JA: '\u{10D05}', CA: '\u{10D06}', HA: '\u{10D07}', KHA: '\u{10D08}', FA: '\u{10D09}',
  DA: '\u{10D0A}', DDA: '\u{10D0B}', RA: '\u{10D0C}', RRA: '\u{10D0D}', ZA: '\u{10D0E}',
  SA: '\u{10D0F}', SHA: '\u{10D10}', KA: '\u{10D11}', GA: '\u{10D12}', LA: '\u{10D13}',
  MA: '\u{10D14}', NA: '\u{10D15}', WA: '\u{10D16}', KINNA_WA: '\u{10D17}', YA: '\u{10D18}',
  KINNA_YA: '\u{10D19}', NGA: '\u{10D1A}', NYA: '\u{10D1B}', VA: '\u{10D1C}',
  VOWEL_A: '\u{10D1D}', VOWEL_I: '\u{10D1E}', VOWEL_U: '\u{10D1F}', VOWEL_E: '\u{10D20}', VOWEL_O: '\u{10D21}',
  SAKIN: '\u{10D22}', NA_KHONNA: '\u{10D23}',
  HARBAHAY: '\u{10D24}', TAHALA: '\u{10D25}', TANA: '\u{10D26}', TASSI: '\u{10D27}',
};

// Rohingyalish dual consonants (h = thick, s = thin, ñ = nasal): dh th kh ch ts ñg ñy.
// 'ng'/'ny'/'sh' are kept as fallbacks for loose spellings; 'ts' approximated with TA.
const CONSONANTS: Record<string, string> = {
  kh: L.KHA, th: L.TTA, dh: L.DDA, ch: L.SHA, ts: L.TA,
  'ñg': L.NGA, 'ñy': L.NYA,
  ng: L.NGA, ny: L.NYA, sh: L.SHA,
  b: L.BA, p: L.PA, t: L.TA, j: L.JA, c: L.CA, h: L.HA, f: L.FA, d: L.DA,
  r: L.RA, 'ç': L.RRA, z: L.ZA, s: L.SA, k: L.KA, g: L.GA, l: L.LA, m: L.MA,
  n: L.NA, w: L.WA, y: L.YA, v: L.VA,
};

const VOWELS: Record<string, string> = {
  a: L.VOWEL_A, i: L.VOWEL_I, u: L.VOWEL_U, e: L.VOWEL_E, o: L.VOWEL_O,
};

const ACCENTED: Record<string, string> = { 'á': 'a', 'í': 'i', 'ú': 'u', 'é': 'e', 'ó': 'o' };

const LATIN_DIGITS_TO_HANIFI: Record<string, string> = Object.fromEntries(
  Array.from({ length: 10 }, (_, i) => [String(i), String.fromCodePoint(0x10d30 + i)])
);

// Longest patterns first so digraphs win over single letters.
const CONSONANT_KEYS = Object.keys(CONSONANTS).sort((a, b) => b.length - a.length);

export interface TransliterationResult {
  output: string;
  warnings: string[];
}

const cpLabel = (ch: string) => `“${ch}” (U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')})`;

// Consonants that take SAKIN at the end of a word.
const SAKIN_AFTER = new Set([L.TA, L.SA, L.SHA, L.FA, L.TTA, L.DA, L.BA, L.PA, L.LA]);
const isLetter = (ch: string | undefined): boolean => ch !== undefined && /[\p{L}\p{M}]/u.test(ch);
const isVowelLetter = (ch: string | undefined): boolean =>
  ch !== undefined && (VOWELS[ch] !== undefined || ACCENTED[ch] !== undefined);
const WORD_AT = /[\p{L}\p{M}]+/uy;

export function latinToHanifi(input: string): TransliterationResult {
  const text = input.normalize('NFC').toLowerCase();
  const warnings = new Set<string>();
  let out = '';
  let atWordStart = true;
  // What the last letter was, for the context rules (cast keeps TypeScript from
  // narrowing it, since emitVowel also sets it).
  let last = '' as '' | 'vowel' | 'consonant';
  let i = 0;

  const emitVowel = (vowel: string, tone: '' | typeof L.HARBAHAY | typeof L.TAHALA) => {
    if (!atWordStart && last === 'vowel' && vowel === 'a' && tone === '') {
      out += L.A; // plain "a" after another vowel: bare carrier, e.g. foayla, keam
    } else {
      if (atWordStart) out += L.A; // vowel carrier at the start of a word
      out += VOWELS[vowel] + tone;
    }
    atWordStart = false;
    last = 'vowel';
  };

  while (i < text.length) {
    const ch = text[i];

    // Whole words the readers spell differently from the letter rules
    if (atWordStart && isLetter(ch)) {
      WORD_AT.lastIndex = i;
      const word = WORD_AT.exec(text)?.[0] ?? '';
      const listed = wordList().get(word);
      if (listed !== undefined) {
        out += listed;
        i += word.length;
        atWordStart = false;
        last = '';
        continue;
      }
    }

    // Accented vowel → vowel + harbahay
    if (ACCENTED[ch]) {
      emitVowel(ACCENTED[ch], L.HARBAHAY);
      i += 1;
      continue;
    }

    // Doubled vowel (aa, ii…) → vowel + tahala
    if (VOWELS[ch]) {
      if (text[i + 1] === ch) {
        emitVowel(ch, L.TAHALA);
        i += 2;
      } else {
        emitVowel(ch, '');
        i += 1;
      }
      continue;
    }

    // Consonants: digraphs first (incl. ñg/ñy), then doubled consonant → tassi
    const match = CONSONANT_KEYS.find(k => text.startsWith(k, i));
    if (!match && ch === 'ñ') {
      // standalone nasalisation mark
      out += L.NA_KHONNA; // keeps the vowel before it: "aña" → a + ñ + bare carrier
      atWordStart = false;
      i += 1;
      continue;
    }
    if (match) {
      let letter = CONSONANTS[match];
      const next = text[i + match.length];
      if (match === 'w' && last === 'consonant') letter = L.KINNA_WA;
      if (match === 'y' && ((last === 'vowel' && isLetter(next) && !isVowelLetter(next)) || (last === 'consonant' && isVowelLetter(next)))) {
        letter = L.KINNA_YA;
      }
      out += letter;
      i += match.length;
      if (text.startsWith(match, i)) {
        out += L.TASSI; // gemination, e.g. "kk", "chch"
        i += match.length;
      }
      if (!isLetter(text[i]) && SAKIN_AFTER.has(letter)) out += L.SAKIN; // word-final t, s, ch …
      atWordStart = false;
      last = 'consonant';
      continue;
    }

    if (LATIN_DIGITS_TO_HANIFI[ch]) {
      out += LATIN_DIGITS_TO_HANIFI[ch];
      atWordStart = false;
      last = '';
      i += 1;
      continue;
    }

    // Whitespace & common punctuation pass through and reset word state
    if (/[\s.,;:!?'"()\-–—\/]/.test(ch)) {
      out += ch;
      atWordStart = true;
      last = '';
      i += 1;
      continue;
    }

    // Unknown character: keep it, warn once
    out += ch;
    warnings.add(cpLabel(ch));
    atWordStart = false;
    last = '';
    i += 1;
  }

  return { output: out, warnings: [...warnings] };
}

const HANIFI_TO_LATIN: Record<number, string> = {
  0x10d00: 'a', 0x10d01: 'b', 0x10d02: 'p', 0x10d03: 't', 0x10d04: 'th',
  0x10d05: 'j', 0x10d06: 'c', 0x10d07: 'h', 0x10d08: 'kh', 0x10d09: 'f',
  0x10d0a: 'd', 0x10d0b: 'dh', 0x10d0c: 'r', 0x10d0d: 'ç', 0x10d0e: 'z',
  0x10d0f: 's', 0x10d10: 'ch', 0x10d11: 'k', 0x10d12: 'g', 0x10d13: 'l',
  0x10d14: 'm', 0x10d15: 'n', 0x10d16: 'w', 0x10d17: 'w', 0x10d18: 'y',
  0x10d19: 'y', 0x10d1a: 'ñg', 0x10d1b: 'ñy', 0x10d1c: 'v',
  0x10d1d: 'a', 0x10d1e: 'i', 0x10d1f: 'u', 0x10d20: 'e', 0x10d21: 'o',
  0x10d23: 'ñ',
};

const VOWEL_TO_ACCENTED: Record<string, string> = { a: 'á', i: 'í', u: 'ú', e: 'é', o: 'ó' };
const VOWEL_CPS = new Set([0x10d1d, 0x10d1e, 0x10d1f, 0x10d20, 0x10d21]);
const CARRIER_A = 0x10d00;

export function hanifiToLatin(input: string): TransliterationResult {
  const warnings = new Set<string>();
  const cps = [...input].map(ch => ch.codePointAt(0)!);
  let out = '';
  let i = 0;

  while (i < cps.length) {
    const cp = cps[i];

    // Carrier A before a vowel letter is silent in Latin
    if (cp === CARRIER_A && VOWEL_CPS.has(cps[i + 1])) {
      i += 1;
      continue;
    }

    // Hanifi digits
    if (cp >= 0x10d30 && cp <= 0x10d39) {
      out += String(cp - 0x10d30);
      i += 1;
      continue;
    }

    // Sakin (vowel killer) has no Latin equivalent
    if (cp === 0x10d22) {
      i += 1;
      continue;
    }

    const latin = HANIFI_TO_LATIN[cp];
    if (latin !== undefined) {
      const next = cps[i + 1];
      if (VOWEL_CPS.has(cp) && next === 0x10d24) {
        out += VOWEL_TO_ACCENTED[latin]; // harbahay → acute accent
        i += 2;
        continue;
      }
      if (VOWEL_CPS.has(cp) && next === 0x10d25) {
        out += latin + latin; // tahala → long (doubled) vowel
        i += 2;
        continue;
      }
      if (VOWEL_CPS.has(cp) && next === 0x10d26) {
        out += VOWEL_TO_ACCENTED[latin]; // tana: approximated with acute
        warnings.add('Tone sign tana (U+10D26) approximated with an acute accent');
        i += 2;
        continue;
      }
      if (next === 0x10d27) {
        out += latin + latin; // tassi → doubled consonant
        i += 2;
        continue;
      }
      out += latin;
      i += 1;
      continue;
    }

    // Stray tone marks (no preceding letter handled above)
    if (cp >= 0x10d24 && cp <= 0x10d27) {
      warnings.add(`Tone sign U+${cp.toString(16).toUpperCase()} without a base letter was skipped`);
      i += 1;
      continue;
    }

    const ch = String.fromCodePoint(cp);
    out += ch;
    if (!/[\s.,;:!?'"()\-–—\/0-9a-z]/i.test(ch)) warnings.add(cpLabel(ch));
    i += 1;
  }

  return { output: out, warnings: [...warnings] };
}

// ---------------------------------------------------------------------------
// Word list: Rohingyalish word → Hanifi spelling, one "word hanifi" pair per
// line. Built from Voice Collect sentences typed in Hanifi by readers
// (December 2026): a word is listed when the letter rules spell it differently
// from the readers, at least two sentences use it, at least 70% of them agree
// on the spelling, and the Hanifi converts back to the same Rohingyalish word.
// Words only: no sentences, names of readers or other personal data.
// ---------------------------------------------------------------------------
let words: Map<string, string> | undefined;

function wordList(): Map<string, string> {
  if (!words) {
    words = new Map();
    for (const line of WORD_LIST.split('\n')) {
      const [latin, hanifi] = line.split(' ');
      if (latin && hanifi) words.set(latin, hanifi);
    }
  }
  return words;
}

export const WORD_LIST = `
aa 𐴀𐴝𐴀
aay 𐴀𐴝𐴀𐴘
aayye 𐴀𐴝𐴥𐴘𐴧𐴠
aañy 𐴀𐴝𐴀𐴛
alaaykum 𐴀𐴝𐴓𐴝𐴥𐴘𐴑𐴟𐴔
alaykum 𐴀𐴝𐴓𐴝𐴘𐴑𐴟𐴔
allahye 𐴀𐴝𐴓𐴧𐴝𐴇𐴘𐴠
ao 𐴀𐴥𐴡
aokkol 𐴀𐴥𐴡𐴑𐴧𐴡𐴓𐴢
aokkole 𐴀𐴥𐴡𐴑𐴧𐴡𐴓𐴠
aokkolor 𐴀𐴥𐴡𐴑𐴧𐴡𐴓𐴡𐴌
aokkolé 𐴀𐴥𐴡𐴑𐴧𐴡𐴓𐴠𐴤
aola 𐴀𐴦𐴡𐴓𐴝
aoy 𐴀𐴥𐴡𐴘
aoyye 𐴀𐴥𐴡𐴘𐴧𐴠
arekbar 𐴀𐴝𐴌𐴀𐴠𐴑𐴁𐴝𐴌
ase 𐴀𐴝𐴏𐴤𐴠
assil 𐴀𐴝𐴏𐴧𐴞𐴓
assíl 𐴀𐴝𐴏𐴧𐴞𐴤𐴓
aybaar 𐴀𐴝𐴘𐴁𐴝𐴥𐴌
aybo 𐴀𐴝𐴘𐴁𐴡
ayboolla 𐴀𐴝𐴘𐴁𐴡𐴥𐴓𐴧𐴝
ayboor 𐴀𐴝𐴘𐴁𐴡𐴥𐴌
aybó 𐴀𐴝𐴘𐴁𐴡𐴤
aychiil 𐴀𐴝𐴙𐴐𐴞𐴥𐴓
ayjó 𐴀𐴝𐴘𐴅𐴡𐴤
aylé 𐴀𐴝𐴘𐴓𐴠𐴤
aytaam 𐴀𐴝𐴘𐴃𐴝𐴥𐴔
aytó 𐴀𐴝𐴘𐴃𐴡𐴤
ayyeedde 𐴀𐴝𐴘𐴧𐴠𐴥𐴊𐴧𐴠
ayyeer 𐴀𐴝𐴘𐴧𐴠𐴥𐴌
ayyé 𐴀𐴝𐴘𐴧𐴠𐴤
ayyéde 𐴀𐴝𐴘𐴧𐴠𐴤𐴊𐴠
ayyó 𐴀𐴝𐴘𐴧𐴡𐴤
aín 𐴀𐴥𐴞𐴦𐴕
aínore 𐴀𐴤𐴞𐴦𐴕𐴡𐴌𐴠
añychtho 𐴀𐴝𐴣𐴙𐴐𐴄𐴡
aó 𐴀𐴤𐴡𐴦
aólor 𐴀𐴤𐴡𐴦𐴓𐴡𐴌
aón 𐴀𐴥𐴡𐴦𐴕
baare 𐴁𐴝𐴀𐴌𐴠
baarkúle 𐴁𐴝𐴀𐴌𐴑𐴟𐴤𐴓𐴠
baaror 𐴁𐴝𐴀𐴌𐴡𐴌
baaré 𐴁𐴝𐴀𐴌𐴠𐴤
baas 𐴁𐴝𐴀𐴏𐴢
baayr 𐴁𐴝𐴀𐴙𐴌
baayré 𐴁𐴝𐴀𐴘𐴌𐴠𐴤
baaywa 𐴁𐴝𐴥𐴘𐴖𐴝
baayye 𐴁𐴝𐴥𐴘𐴧𐴠
baayyore 𐴁𐴝𐴥𐴘𐴧𐴡𐴌𐴠
bala 𐴁𐴤𐴝𐴓𐴝
banaytó 𐴁𐴝𐴕𐴝𐴘𐴃𐴡𐴤
banayya 𐴁𐴝𐴕𐴝𐴘𐴧𐴝
banayyé 𐴁𐴝𐴕𐴝𐴘𐴧𐴠𐴤
banayyéde 𐴁𐴝𐴕𐴝𐴘𐴧𐴠𐴤𐴊𐴠
baraayloyr 𐴁𐴝𐴌𐴝𐴥𐴘𐴓𐴡𐴙𐴌
bayye 𐴁𐴝𐴘𐴧𐴠
bañych 𐴁𐴝𐴣𐴙𐴐𐴢
bañychoor 𐴁𐴝𐴣𐴘𐴐𐴡𐴥𐴌
beg 𐴁𐴠𐴒𐴢
benayla 𐴁𐴠𐴕𐴝𐴘𐴓𐴝
beraybó 𐴁𐴠𐴌𐴝𐴘𐴁𐴡𐴤
beraytó 𐴁𐴠𐴌𐴝𐴘𐴃𐴡𐴤
besoyya 𐴁𐴠𐴏𐴡𐴘𐴧𐴝
boayyóre 𐴁𐴡𐴀𐴘𐴧𐴡𐴤𐴌𐴠
booyne 𐴁𐴡𐴥𐴘𐴕𐴠
booynor 𐴁𐴡𐴥𐴘𐴕𐴡𐴌
bow 𐴁𐴡𐴖𐴢
boyn 𐴁𐴡𐴙𐴥𐴕
boytaam 𐴁𐴡𐴘𐴃𐴝𐴥𐴔
boytó 𐴁𐴡𐴘𐴃𐴡𐴤
boyyar 𐴁𐴡𐴘𐴧𐴝𐴌
boyyaror 𐴁𐴡𐴘𐴧𐴝𐴌𐴡𐴌
boyyé 𐴁𐴡𐴘𐴧𐴠𐴤
boyyí 𐴁𐴡𐴘𐴧𐴞𐴤
boyyó 𐴁𐴡𐴘𐴧𐴡𐴤
buddíola 𐴁𐴟𐴊𐴧𐴞𐴤𐴀𐴡𐴓𐴝
bábote 𐴁𐴝𐴦𐴁𐴡𐴃𐴠
bábute 𐴁𐴝𐴦𐴁𐴟𐴃𐴠
báde 𐴁𐴝𐴦𐴊𐴠
bádeyó 𐴁𐴝𐴦𐴊𐴠𐴘𐴡𐴤
bádor 𐴁𐴝𐴦𐴊𐴡𐴌
báré 𐴁𐴝𐴦𐴌𐴠𐴤
báyye 𐴁𐴝𐴤𐴘𐴧𐴠
béch 𐴁𐴠𐴦𐴐𐴢
béchbaak 𐴁𐴠𐴦𐴐𐴁𐴝𐴥𐴑
chure 𐴐𐴥𐴟𐴌𐴠
chíkaybá 𐴐𐴞𐴤𐴑𐴝𐴘𐴁𐴝𐴤
chíkayye 𐴐𐴞𐴤𐴑𐴝𐴘𐴧𐴠
chíkayyé 𐴐𐴞𐴤𐴑𐴝𐴘𐴧𐴠𐴤
chóñt 𐴐𐴥𐴡𐴦𐴣𐴃𐴢
dahaayye 𐴊𐴝𐴇𐴝𐴥𐴘𐴧𐴠
dhaay 𐴋𐴝𐴀𐴘
dhaaye 𐴋𐴝𐴀𐴘𐴠
dhaayor 𐴋𐴝𐴀𐴘𐴡𐴌
dhaayot 𐴋𐴝𐴀𐴘𐴡𐴃𐴢
dhaayye 𐴋𐴝𐴀𐴘𐴧𐴠
dhaylor 𐴋𐴝𐴘𐴓𐴡𐴌
dhooyl 𐴋𐴡𐴥𐴙𐴓
dhóñar 𐴋𐴡𐴦𐴣𐴀𐴌
diyye 𐴊𐴞𐴘𐴧𐴠
diyyi 𐴊𐴞𐴘𐴧𐴞
diyyé 𐴊𐴞𐴘𐴧𐴠𐴤
diyyí 𐴊𐴞𐴘𐴧𐴞𐴤
dua 𐴊𐴟𐴀𐴝
duadir 𐴊𐴟𐴀𐴝𐴊𐴞𐴌
duuybar 𐴊𐴟𐴥𐴘𐴁𐴝𐴌
duychoot 𐴊𐴟𐴘𐴐𐴡𐴥𐴃𐴢
duñyjja 𐴊𐴟𐴣𐴙𐴅𐴧𐴝
dá 𐴊𐴝𐴦
dáwot 𐴊𐴝𐴦𐴖𐴡𐴃𐴢
dáy 𐴊𐴝𐴦𐴘
dón 𐴊𐴡𐴦𐴕
dónor 𐴊𐴡𐴦𐴕𐴡𐴌
dúdoor 𐴊𐴟𐴦𐴊𐴡𐴥𐴌
dúñr 𐴊𐴟𐴦𐴣𐴌
dúñri 𐴊𐴟𐴦𐴣𐴌𐴞
ekhon 𐴀𐴠𐴈𐴥𐴡𐴕
enách 𐴀𐴠𐴕𐴤𐴝𐴦𐴐𐴢
faaddi 𐴉𐴝𐴀𐴊𐴧𐴞
faaroor 𐴉𐴝𐴀𐴌𐴡𐴥𐴌
faarot 𐴉𐴝𐴀𐴌𐴡𐴃𐴢
faaysela 𐴉𐴝𐴥𐴘𐴏𐴠𐴓𐴝
fariyyuum 𐴉𐴝𐴌𐴞𐴘𐴧𐴟𐴥𐴔
fayba 𐴉𐴝𐴘𐴁𐴝
faybo 𐴉𐴝𐴘𐴁𐴡
faybollá 𐴉𐴝𐴘𐴁𐴡𐴓𐴧𐴝𐴤
faysala 𐴉𐴝𐴘𐴏𐴝𐴓𐴝
fayyé 𐴉𐴝𐴘𐴧𐴠𐴤
fayyí 𐴉𐴝𐴘𐴧𐴞𐴤
fise 𐴉𐴞𐴏𐴥𐴠
foayla 𐴉𐴡𐴀𐴘𐴓𐴝
foaylar 𐴉𐴡𐴀𐴘𐴓𐴝𐴌
foaylá 𐴉𐴡𐴀𐴘𐴓𐴝𐴤
foayroot 𐴉𐴡𐴀𐴘𐴌𐴡𐴥𐴃𐴢
fooyla 𐴉𐴡𐴥𐴘𐴓𐴝
foyar 𐴉𐴡𐴙𐴀𐴌
foychaar 𐴉𐴡𐴘𐴐𐴝𐴥𐴌
foyda 𐴉𐴡𐴘𐴊𐴝
foyla 𐴉𐴡𐴘𐴓𐴝
foçosiyye 𐴉𐴡𐴍𐴡𐴏𐴞𐴘𐴧𐴠
furayya 𐴉𐴟𐴌𐴝𐴘𐴧𐴝
fuuñych 𐴉𐴟𐴥𐴣𐴙𐴐𐴢
fá 𐴉𐴝𐴦
félaylam 𐴉𐴠𐴤𐴓𐴝𐴘𐴓𐴝𐴔
félayto 𐴉𐴠𐴤𐴓𐴝𐴘𐴃𐴡
félayye 𐴉𐴠𐴤𐴓𐴝𐴘𐴧𐴠
fúwañyjja 𐴉𐴟𐴤𐴖𐴝𐴣𐴙𐴅𐴧𐴝
gaa 𐴒𐴝𐴀
gaala 𐴒𐴝𐴀𐴓𐴝
gaay 𐴒𐴝𐴀𐴘
gaayl 𐴒𐴝𐴀𐴙𐴓𐴢
gaygoru 𐴒𐴝𐴘𐴒𐴡𐴌𐴟
gaytó 𐴒𐴝𐴘𐴃𐴡𐴤
giyee 𐴒𐴞𐴘𐴠𐴧
giyooyde 𐴒𐴞𐴘𐴡𐴥𐴘𐴊𐴠
giyye 𐴒𐴞𐴘𐴧𐴠
giyyooy 𐴒𐴞𐴘𐴧𐴡𐴥𐴘
giyyé 𐴒𐴞𐴘𐴧𐴠𐴤
giyyí 𐴒𐴞𐴘𐴧𐴞𐴤
goawr 𐴒𐴡𐴀𐴗𐴌
gorooyya 𐴒𐴡𐴌𐴡𐴥𐴘𐴧𐴝
gorooyyar 𐴒𐴡𐴌𐴡𐴥𐴘𐴧𐴝𐴌
gá 𐴒𐴝𐴦
gár 𐴒𐴝𐴦𐴌
gátzor 𐴒𐴝𐴦𐴃𐴎𐴡𐴌
gázor 𐴒𐴝𐴦𐴎𐴡𐴌
gázzor 𐴒𐴝𐴦𐴎𐴧𐴡𐴌
gés 𐴒𐴥𐴠𐴦𐴏𐴢
góyya 𐴒𐴡𐴦𐴘𐴧𐴝
haal 𐴇𐴝𐴥𐴓
haari 𐴇𐴝𐴀𐴌𐴞
haas 𐴇𐴦𐴝𐴥𐴏𐴢
haaybar 𐴇𐴝𐴥𐴘𐴁𐴝𐴌
haayle 𐴇𐴝𐴥𐴘𐴓𐴠
heçe 𐴇𐴥𐴠𐴍𐴠
hibaye 𐴇𐴥𐴞𐴁𐴝𐴘𐴠
hoybaar 𐴇𐴡𐴘𐴁𐴝𐴥𐴌
hoylé 𐴇𐴡𐴘𐴓𐴠𐴤
hoytó 𐴇𐴡𐴘𐴃𐴡𐴤
hoyye 𐴇𐴡𐴘𐴧𐴠
hoyyede 𐴇𐴡𐴘𐴧𐴠𐴊𐴠
hoyyé 𐴇𐴡𐴘𐴧𐴠𐴤
hoyyéde 𐴇𐴡𐴘𐴧𐴠𐴤𐴊𐴠
háftaat 𐴇𐴝𐴤𐴉𐴃𐴝𐴥𐴃
híbayye 𐴇𐴞𐴤𐴁𐴝𐴘𐴧𐴠
hór 𐴇𐴡𐴦𐴌
hóy 𐴇𐴡𐴦𐴘
januari 𐴅𐴝𐴕𐴟𐴀𐴝𐴌𐴞
jári 𐴅𐴝𐴦𐴌𐴞
jún 𐴅𐴟𐴦𐴕
kaadh 𐴑𐴝𐴀𐴋
kaardh 𐴑𐴝𐴀𐴌𐴋
kaath 𐴑𐴝𐴀𐴄𐴢
kaathoot 𐴑𐴝𐴀𐴄𐴡𐴥𐴃𐴢
kengorí 𐴑𐴠𐴕𐴒𐴡𐴌𐴞𐴤
khaaybar 𐴈𐴝𐴥𐴘𐴁𐴝𐴌
khaaybolla 𐴈𐴝𐴥𐴘𐴁𐴡𐴓𐴧𐴝
khaaybor 𐴈𐴝𐴥𐴘𐴁𐴡𐴌
khaayye 𐴈𐴝𐴥𐴘𐴧𐴠
khaayyi 𐴈𐴝𐴥𐴘𐴧𐴞
khayyé 𐴈𐴝𐴘𐴧𐴠𐴤
khoaylé 𐴈𐴡𐴀𐴘𐴓𐴠𐴤
khoek 𐴈𐴡𐴀𐴠𐴑
khono 𐴈𐴡𐴕𐴤𐴡
khooyle 𐴈𐴡𐴥𐴘𐴓𐴠
khoybollá 𐴈𐴡𐴘𐴁𐴡𐴓𐴧𐴝𐴤
khoyboolla 𐴈𐴡𐴘𐴁𐴡𐴥𐴓𐴧𐴝
khoybó 𐴈𐴡𐴘𐴁𐴡𐴤
khoyle 𐴈𐴡𐴘𐴓𐴠
khoylé 𐴈𐴡𐴘𐴓𐴠𐴤
khoytó 𐴈𐴡𐴘𐴃𐴡𐴤
khoyye 𐴈𐴡𐴘𐴧𐴠
khoyyede 𐴈𐴡𐴘𐴧𐴠𐴊𐴠
khoyyedé 𐴈𐴡𐴘𐴧𐴠𐴊𐴠𐴤
khoyyuum 𐴈𐴡𐴘𐴧𐴟𐴥𐴔
khoyyé 𐴈𐴡𐴘𐴧𐴠𐴤
khoyyéde 𐴈𐴡𐴘𐴧𐴠𐴤𐴊𐴠
khoyyí 𐴈𐴡𐴘𐴧𐴞𐴤
khoyyíde 𐴈𐴡𐴘𐴧𐴞𐴤𐴊𐴠
khálotor 𐴈𐴤𐴝𐴦𐴓𐴡𐴃𐴡𐴌
khór 𐴈𐴡𐴦𐴌
khóñlar 𐴈𐴡𐴦𐴣𐴓𐴝𐴌
kiyeet 𐴑𐴞𐴘𐴠𐴥𐴃
kiyollahoylé 𐴑𐴞𐴘𐴡𐴓𐴧𐴝𐴇𐴡𐴘𐴓𐴠𐴤
kiyoollahoylé 𐴑𐴞𐴘𐴡𐴥𐴓𐴧𐴝𐴇𐴡𐴘𐴓𐴠𐴤
krikeeth 𐴑𐴌𐴞𐴑𐴠𐴥𐴄
kyar 𐴑𐴘𐴝𐴌
káfí 𐴑𐴝𐴦𐴉𐴞𐴤
kánun 𐴑𐴝𐴦𐴕𐴟𐴕
kánunor 𐴑𐴝𐴦𐴕𐴟𐴕𐴡𐴌
kélaytaam 𐴑𐴠𐴤𐴓𐴝𐴘𐴃𐴝𐴥𐴔
kélayto 𐴑𐴠𐴤𐴓𐴝𐴘𐴃𐴡
kélaytó 𐴑𐴠𐴤𐴓𐴝𐴘𐴃𐴡𐴤
laasor 𐴓𐴝𐴀𐴏𐴡𐴌
laayn 𐴓𐴝𐴀𐴙𐴕
laynor 𐴓𐴝𐴘𐴕𐴡𐴌
laynot 𐴓𐴝𐴘𐴕𐴡𐴃𐴢
leka 𐴓𐴠𐴑𐴤𐴝
low 𐴓𐴡𐴖𐴢
loybo 𐴓𐴡𐴘𐴁𐴡
loygiyílam 𐴓𐴡𐴘𐴒𐴞𐴘𐴞𐴤𐴓𐴝𐴔
loyto 𐴓𐴡𐴘𐴃𐴡
loytó 𐴓𐴡𐴘𐴃𐴡𐴤
loyyanó 𐴓𐴡𐴘𐴧𐴝𐴕𐴡𐴤
loyye 𐴓𐴡𐴘𐴧𐴠
loyyoré 𐴓𐴡𐴘𐴧𐴡𐴌𐴠𐴤
loyyé 𐴓𐴡𐴘𐴧𐴠𐴤
loyza 𐴓𐴡𐴘𐴎𐴝
loyzay 𐴓𐴡𐴘𐴎𐴝𐴘
loyzayboolla 𐴓𐴡𐴘𐴎𐴝𐴘𐴁𐴡𐴥𐴓𐴧𐴝
loyzayté 𐴓𐴡𐴘𐴎𐴝𐴘𐴃𐴠𐴤
loyzaytó 𐴓𐴡𐴘𐴎𐴝𐴘𐴃𐴡𐴤
loyzo 𐴓𐴡𐴘𐴎𐴡
loyzon 𐴓𐴡𐴘𐴎𐴡𐴕
lót 𐴓𐴡𐴦𐴃𐴢
lów 𐴓𐴡𐴦𐴖
maak 𐴔𐴝𐴀𐴑
maani 𐴔𐴝𐴀𐴕𐴞
maasuus 𐴔𐴝𐴀𐴏𐴟𐴥𐴏𐴢
malaychíyat 𐴔𐴝𐴓𐴝𐴘𐴐𐴞𐴤𐴘𐴝𐴃𐴢
maróyya 𐴔𐴝𐴌𐴡𐴦𐴘𐴧𐴝
maw 𐴔𐴝𐴖𐴢
maychoot 𐴔𐴝𐴘𐴐𐴡𐴥𐴃𐴢
mayya 𐴔𐴝𐴘𐴧𐴝
mayyafuwa 𐴔𐴝𐴘𐴧𐴝𐴉𐴟𐴖𐴝
mayyafuwayn 𐴔𐴝𐴘𐴧𐴝𐴉𐴟𐴖𐴝𐴙𐴕
mochur 𐴔𐴡𐴐𐴦𐴟𐴌
mochwara 𐴔𐴡𐴐𐴖𐴝𐴌𐴝
mochúr 𐴔𐴡𐴐𐴥𐴟𐴦𐴌
mosooytor 𐴔𐴡𐴏𐴡𐴥𐴘𐴃𐴡𐴌
mosooytot 𐴔𐴡𐴏𐴡𐴥𐴘𐴃𐴡𐴃𐴢
moydanot 𐴔𐴡𐴘𐴊𐴝𐴕𐴡𐴃𐴢
muazzin 𐴔𐴟𐴀𐴝𐴎𐴧𐴞𐴕
mubaaylor 𐴔𐴟𐴁𐴝𐴥𐴘𐴓𐴡𐴌
má 𐴔𐴝𐴦
mána 𐴔𐴝𐴦𐴕𐴝
máñ 𐴔𐴝𐴦𐴣
máñbaf 𐴔𐴝𐴦𐴣𐴁𐴝𐴉𐴢
máñr 𐴔𐴝𐴦𐴣𐴌
máñwá 𐴔𐴝𐴦𐴣𐴖𐴝𐴤
máñye 𐴔𐴝𐴦𐴣𐴘𐴠
mé 𐴔𐴠𐴦
mówzin 𐴔𐴡𐴦𐴖𐴎𐴞𐴕
naas 𐴕𐴝𐴀𐴏𐴢
naayde 𐴕𐴝𐴥𐴘𐴊𐴠
nethwaak 𐴕𐴠𐴄𐴖𐴝𐴥𐴑
noaylé 𐴕𐴡𐴀𐴘𐴓𐴠𐴤
nooyte 𐴕𐴡𐴥𐴘𐴃𐴠
noyya 𐴕𐴡𐴘𐴧𐴝
nozayyó 𐴕𐴡𐴎𐴝𐴘𐴧𐴡𐴤
noó 𐴕𐴡𐴀𐴡𐴤
nélay 𐴕𐴠𐴦𐴓𐴝𐴘
néli 𐴕𐴠𐴦𐴓𐴞
nóayte 𐴕𐴡𐴤𐴀𐴝𐴘𐴃𐴠
oowk 𐴀𐴡𐴥𐴗𐴑
ooybar 𐴀𐴡𐴥𐴘𐴁𐴝𐴌
ooybo 𐴀𐴡𐴥𐴘𐴁𐴡
ooybó 𐴀𐴡𐴥𐴘𐴁𐴡𐴤
ooygiyoy 𐴀𐴡𐴥𐴘𐴒𐴞𐴘𐴡𐴘
ooyle 𐴀𐴡𐴥𐴘𐴓𐴠
ooyleyo 𐴀𐴡𐴥𐴘𐴓𐴠𐴘𐴡
ooyte 𐴀𐴡𐴥𐴘𐴃𐴠
ooyto 𐴀𐴡𐴥𐴘𐴃𐴡
ooyye 𐴀𐴡𐴥𐴘𐴧𐴠
ooyyede 𐴀𐴡𐴥𐴘𐴧𐴠𐴊𐴠
ooyyedé 𐴀𐴡𐴥𐴘𐴧𐴠𐴊𐴠𐴤
ooyyi 𐴀𐴡𐴥𐴘𐴧𐴞
ooyyore 𐴀𐴡𐴥𐴘𐴧𐴡𐴌𐴠
ooyyé 𐴀𐴡𐴥𐴘𐴧𐴠𐴤
ooyza 𐴀𐴡𐴥𐴘𐴎𐴝
ooyzaygoy 𐴀𐴡𐴥𐴘𐴎𐴝𐴘𐴒𐴡𐴘
oybó 𐴀𐴡𐴘𐴁𐴡𐴤
oyte 𐴀𐴡𐴘𐴃𐴠
oyyé 𐴀𐴡𐴘𐴧𐴠𐴤
poygam 𐴂𐴡𐴘𐴒𐴝𐴔
pyin 𐴂𐴘𐴞𐴕
pyinoor 𐴂𐴘𐴞𐴕𐴡𐴥𐴌
pyinot 𐴂𐴘𐴞𐴕𐴡𐴃𐴢
raychoon 𐴌𐴝𐴘𐴐𐴡𐴥𐴕
raytor 𐴌𐴝𐴘𐴃𐴡𐴌
raytot 𐴌𐴝𐴘𐴃𐴡𐴃𐴢
rizalth 𐴌𐴞𐴎𐴥𐴝𐴓𐴄𐴢
roawn 𐴌𐴡𐴀𐴗𐴕
roybare 𐴌𐴡𐴘𐴁𐴝𐴌𐴠
roydot 𐴌𐴡𐴘𐴊𐴡𐴃𐴢
ruhañggya 𐴌𐴟𐴇𐴥𐴝𐴚𐴒𐴙𐴝
ruhañggyar 𐴌𐴟𐴇𐴥𐴝𐴚𐴒𐴙𐴝𐴌
ruyto 𐴌𐴟𐴘𐴃𐴡
ruyyí 𐴌𐴟𐴘𐴧𐴞𐴤
róy 𐴌𐴡𐴦𐴘
róybar 𐴌𐴡𐴦𐴘𐴁𐴝𐴌
róybare 𐴌𐴡𐴦𐴘𐴁𐴝𐴌𐴠
saa 𐴏𐴝𐴀
saaddé 𐴏𐴝𐴀𐴊𐴧𐴠𐴤
saar 𐴏𐴝𐴀𐴌
saay 𐴏𐴝𐴀𐴘
saayr 𐴏𐴝𐴀𐴙𐴌
saayto 𐴏𐴝𐴀𐴘𐴃𐴡
saayya 𐴏𐴝𐴥𐴘𐴧𐴝
sayboolla 𐴏𐴝𐴘𐴁𐴡𐴥𐴓𐴧𐴝
sayró 𐴏𐴝𐴘𐴌𐴡𐴤
sayrómikká 𐴏𐴝𐴘𐴌𐴡𐴤𐴔𐴞𐴑𐴧𐴝𐴤
saytaam 𐴏𐴝𐴘𐴃𐴝𐴥𐴔
sayté 𐴏𐴝𐴘𐴃𐴠𐴤
saytó 𐴏𐴝𐴘𐴃𐴡𐴤
sayyé 𐴏𐴝𐴘𐴧𐴠𐴤
sayyí 𐴏𐴝𐴘𐴧𐴞𐴤
soloyya 𐴏𐴡𐴓𐴡𐴘𐴧𐴝
sooyyi 𐴏𐴡𐴥𐴘𐴧𐴞
sowk 𐴏𐴡𐴗𐴑
soyloor 𐴏𐴡𐴘𐴓𐴡𐴥𐴌
soylor 𐴏𐴡𐴘𐴓𐴡𐴌
soyloré 𐴏𐴡𐴘𐴓𐴡𐴌𐴠𐴤
soyyi 𐴏𐴡𐴘𐴧𐴞
sár 𐴏𐴝𐴦𐴌
sói 𐴏𐴡𐴤𐴀𐴞
sól 𐴏𐴥𐴡𐴦𐴓𐴢
sóñy 𐴏𐴡𐴦𐴛
sóñydar 𐴏𐴡𐴦𐴛𐴊𐴝𐴌
taake 𐴃𐴝𐴀𐴑𐴠
taañy 𐴃𐴝𐴀𐴛
take 𐴃𐴤𐴝𐴑𐴠
tamám 𐴃𐴝𐴔𐴥𐴝𐴦𐴔
tarbáde 𐴃𐴝𐴌𐴁𐴝𐴦𐴊𐴠
taw 𐴃𐴝𐴖𐴢
thaw 𐴄𐴝𐴖𐴢
thaymollá 𐴄𐴝𐴘𐴔𐴡𐴓𐴧𐴝𐴤
thaymor 𐴄𐴝𐴘𐴔𐴡𐴌
thaymot 𐴄𐴝𐴘𐴔𐴡𐴃𐴢
thow 𐴄𐴡𐴖𐴢
thíni 𐴄𐴞𐴦𐴕𐴞
tooyle 𐴃𐴡𐴥𐴘𐴓𐴠
tooylé 𐴃𐴡𐴥𐴘𐴓𐴠𐴤
toyyar 𐴃𐴡𐴘𐴧𐴝𐴌
toyyari 𐴃𐴡𐴘𐴧𐴝𐴌𐴞
tuwaaw 𐴃𐴟𐴖𐴝𐴥𐴖𐴢
tuwñttu 𐴃𐴟𐴖𐴣𐴥𐴃𐴧𐴟
tájub 𐴃𐴝𐴦𐴅𐴟𐴁𐴢
tárif 𐴃𐴝𐴦𐴌𐴞𐴉𐴢
táy 𐴃𐴥𐴝𐴦𐴘
táytay 𐴃𐴝𐴦𐴘𐴃𐴝𐴘
tóytta 𐴃𐴡𐴦𐴙𐴃𐴧𐴝
uybá 𐴀𐴟𐴘𐴁𐴝𐴤
wáfes 𐴖𐴝𐴦𐴉𐴠𐴏𐴢
wóre 𐴖𐴡𐴦𐴌𐴠
wóror 𐴖𐴡𐴦𐴌𐴡𐴌
wóré 𐴖𐴡𐴦𐴌𐴠𐴤
yaanor 𐴘𐴝𐴀𐴕𐴡𐴌
yaanoré 𐴘𐴝𐴀𐴕𐴡𐴌𐴠𐴤
yaanot 𐴘𐴝𐴀𐴕𐴡𐴃𐴢
yaané 𐴘𐴝𐴀𐴕𐴠𐴤
yaarbáde 𐴘𐴝𐴥𐴌𐴁𐴝𐴦𐴊𐴠
ywar 𐴘𐴖𐴝𐴌
yád 𐴘𐴝𐴦𐴊𐴢
yán 𐴘𐴥𐴝𐴦𐴕
yánore 𐴘𐴤𐴝𐴦𐴕𐴡𐴌𐴠
yár 𐴘𐴥𐴝𐴦𐴌
yát 𐴘𐴝𐴦𐴃𐴢
zaa 𐴎𐴝𐴀
zaate 𐴎𐴝𐴀𐴃𐴠
zahañs 𐴎𐴝𐴇𐴝𐴣𐴥𐴏𐴢
zamayye 𐴎𐴝𐴔𐴝𐴘𐴧𐴠
zayba 𐴎𐴝𐴘𐴁𐴝
zaybar 𐴎𐴝𐴘𐴁𐴝𐴌
zaybo 𐴎𐴝𐴘𐴁𐴡
zaybollá 𐴎𐴝𐴘𐴁𐴡𐴓𐴧𐴝𐴤
zaybó 𐴎𐴝𐴘𐴁𐴡𐴤
zayfaribó 𐴎𐴝𐴘𐴉𐴝𐴌𐴞𐴁𐴡𐴤
zaygooy 𐴎𐴝𐴘𐴒𐴡𐴥𐴘
zaylé 𐴎𐴝𐴘𐴓𐴠𐴤
zayte 𐴎𐴝𐴘𐴃𐴠
zayto 𐴎𐴝𐴘𐴃𐴡
zaytó 𐴎𐴝𐴘𐴃𐴡𐴤
zayyum 𐴎𐴝𐴘𐴧𐴟𐴔
zitoyya 𐴎𐴞𐴃𐴡𐴘𐴧𐴝
zolaybaar 𐴎𐴡𐴓𐴝𐴘𐴁𐴝𐴥𐴌
zorúri 𐴎𐴡𐴌𐴟𐴦𐴌𐴞
zow 𐴎𐴡𐴖𐴢
záte 𐴎𐴝𐴦𐴃𐴠
zógooy 𐴎𐴡𐴦𐴒𐴡𐴥𐴘
zón 𐴎𐴡𐴦𐴕
zónor 𐴎𐴡𐴦𐴕𐴡𐴌
zóñlot 𐴎𐴡𐴦𐴣𐴓𐴡𐴃𐴢
ám 𐴀𐴝𐴦𐴔
ásan 𐴀𐴝𐴦𐴏𐴝𐴕
áy 𐴀𐴝𐴦𐴘
íbayye 𐴀𐴞𐴤𐴁𐴝𐴘𐴧𐴠
ókkol 𐴀𐴡𐴤𐴑𐴧𐴡𐴓
óla 𐴀𐴡𐴦𐴓𐴝
ólat 𐴀𐴡𐴦𐴓𐴝𐴃𐴢
óne 𐴀𐴡𐴦𐴕𐴠
ónor 𐴀𐴡𐴦𐴕𐴡𐴌
ónoré 𐴀𐴡𐴦𐴕𐴡𐴌𐴠𐴤
ónottuun 𐴀𐴡𐴦𐴕𐴡𐴃𐴧𐴟𐴥𐴕
óre 𐴀𐴡𐴦𐴌𐴠
óror 𐴀𐴡𐴦𐴌𐴡𐴌
óyn 𐴀𐴡𐴦𐴙𐴕
óynor 𐴀𐴡𐴦𐴘𐴕𐴡𐴌
óyye 𐴀𐴡𐴤𐴘𐴧𐴠
óñl 𐴀𐴡𐴦𐴣𐴓𐴢
óñlar 𐴀𐴡𐴦𐴣𐴓𐴝𐴌
óñllat 𐴀𐴡𐴦𐴣𐴓𐴧𐴝𐴃𐴢
óñlor 𐴀𐴡𐴦𐴣𐴓𐴡𐴌
`;
