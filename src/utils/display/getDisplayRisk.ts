import { DisplayRiskEnum } from 'types/displayRisk.types';

// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]|\u2028|\u2029/u;

const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/u;

const INVISIBLE_CHARACTERS =
  /[\u00AD\u061C\u115F\u1160\u180E\u200B-\u200F\u2060-\u2064\u3164\uFEFF\uFFA0]|\u034F|\u17B4|\u17B5/u;

// tag characters are expected only inside a subdivision flag emoji (U+1F3F4 ...)
const STRAY_TAG_CHARACTERS =
  /(?<!\u{1F3F4}[\u{E0020}-\u{E007E}]*)[\u{E0000}-\u{E007F}]/u;

// a variation selector after a Latin letter or digit renders the same as the letter alone;
// a digit followed by U+FE0F U+20E3 is a keycap emoji
const LATIN_VARIATION_SEQUENCES =
  /[0-9\p{Script=Latin}][\uFE00-\uFE0F\u{E0100}-\u{E01EF}](?!\u20E3)/u;

const LATIN = /\p{Script=Latin}/u;

const LATIN_LOOKALIKES =
  /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}]/u;

// Cyrillic, Greek and Armenian letters drawn like Latin ones
const LATIN_LOOKALIKE_LETTERS = new Set(
  'АВЕКМНОРСТХЅІЈҮаеорсухѕіјһԁԛԝ' + 'ΑΒΕΖΗΙΚΜΝΟΡΤΥΧον' + 'ՕՍօոսզցհ'
);

const LETTERS = /\p{L}/gu;

// eslint-disable-next-line no-control-regex
const NON_ASCII_CHARACTERS = /[^\u0000-\u007F]/gu;

const ASCII_LETTERS_OR_DIGITS = /^[A-Za-z0-9]+$/;

// e.g. "ЕТН" written only with Cyrillic letters
const isLatinLookalikeWord = (value: string) => {
  const letters = value.match(LETTERS) ?? [];

  return (
    letters.length > 0 &&
    !LATIN.test(value) &&
    letters.every((letter) => LATIN_LOOKALIKE_LETTERS.has(letter))
  );
};

// fullwidth and mathematical letters and digits, e.g. U+FF35 (fullwidth U)
const hasLetterVariants = (value: string) =>
  (value.match(NON_ASCII_CHARACTERS) ?? []).some((character) =>
    ASCII_LETTERS_OR_DIGITS.test(character.normalize('NFKC'))
  );

const getValueRisk = (value: string): DisplayRiskEnum => {
  if (CONTROL_CHARACTERS.test(value) || BIDI_CONTROLS.test(value)) {
    return DisplayRiskEnum.blocked;
  }

  if (
    INVISIBLE_CHARACTERS.test(value) ||
    STRAY_TAG_CHARACTERS.test(value) ||
    LATIN_VARIATION_SEQUENCES.test(value) ||
    (LATIN.test(value) && LATIN_LOOKALIKES.test(value)) ||
    isLatinLookalikeWord(value) ||
    hasLetterVariants(value)
  ) {
    return DisplayRiskEnum.suspicious;
  }

  return DisplayRiskEnum.clean;
};

export const getDisplayRisk = (
  ...values: Array<string | null | undefined>
): DisplayRiskEnum => {
  const risks = values
    .filter((value): value is string => typeof value === 'string')
    .map(getValueRisk);

  if (risks.includes(DisplayRiskEnum.blocked)) {
    return DisplayRiskEnum.blocked;
  }

  if (risks.includes(DisplayRiskEnum.suspicious)) {
    return DisplayRiskEnum.suspicious;
  }

  return DisplayRiskEnum.clean;
};
