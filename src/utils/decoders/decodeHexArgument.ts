const HEX_DIGITS = /^[0-9a-f]*$/i;

// any letter case and any number of leading zeros; an empty value is 0
export const parseHexNumber = (value: string): bigint | null => {
  if (typeof value !== 'string' || !HEX_DIGITS.test(value)) {
    return null;
  }

  return value.length === 0 ? BigInt(0) : BigInt(`0x${value}`);
};

// a data field argument, read as the bytes it encodes
export const decodeHexArgument = (argument: string): bigint | null => {
  if (typeof argument !== 'string' || argument.length % 2 !== 0) {
    return null;
  }

  return parseHexNumber(argument);
};

export const toEvenHex = (value: bigint) => {
  const hex = value.toString(16);

  return hex.length % 2 ? `0${hex}` : hex;
};

const TOKEN_IDENTIFIER = /^[A-Za-z0-9-]+$/;

export const decodeTokenArgument = (argument: string): string | null => {
  if (
    typeof argument !== 'string' ||
    argument.length === 0 ||
    argument.length % 2 !== 0 ||
    !HEX_DIGITS.test(argument)
  ) {
    return null;
  }

  const token = Buffer.from(argument, 'hex').toString('latin1');

  return TOKEN_IDENTIFIER.test(token) ? token : null;
};
