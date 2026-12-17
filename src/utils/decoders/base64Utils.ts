/**
 * @description Checks if a string is base64 encoded
 * The detection difficulty stands in the format of an encoded string that initially had non-ASCII characters
 *
 * Usually, when decoding a base64 string, if the result has non-ASCII characters,
 * it means that the string was encoded, however, this is not always the case
 *
 * @example If we encode a string with non-ASCII characters like "👋wxyz{|}~���" to base64
 * the decoded result will also contain non-ASCII characters, but the strings is valid
 * For the scenarios above, the Buffer.from() conversion is not equal to the atob() conversion
 * and, the encoded string format is also different from a regular base64 string (e.g. "GamRHHZiaUR3bjVtQQ==")
 *
 * Solution:
 * - if any conversion fails (atob(), btoa() or Buffer.from()), it is definitely not an encoded string
 * - if the string is equal
 *
 * @see The tests for this function are in src/utils/decoders/tests/base64Utils.test.ts
 * @param str
 */
export function isStringBase64(str: string) {
  if (!str) {
    return false;
  }

  try {
    // Try to decode the string and encode it back using base64 functions
    const atobDecoded = atob(str);
    const btoaEncoded = btoa(atobDecoded);
    const bufferFromDecoded = Buffer.from(str, 'base64').toString('utf8');
    const bufferFromEncoded = Buffer.from(bufferFromDecoded, 'utf8').toString(
      'base64'
    );

    // If the result is equal to the initial string, apart from the padding
    const withoutPadding = (value: string) => value.replace(/=+$/, '');
    const unpadded = withoutPadding(str);
    const isBtoaEqual = withoutPadding(btoaEncoded) === unpadded;
    const isBufferFromBase64Equal =
      withoutPadding(bufferFromEncoded) === unpadded;
    const isEqualToInitialString = isBtoaEqual && isBufferFromBase64Equal;

    if (isEqualToInitialString) {
      // it is a regular base64 string
      return true;
    }
  } catch (_) {
    return false;
  }

  return false;
}

export function encodeToBase64(string: string) {
  try {
    return Buffer.from(string, 'utf8').toString('base64');
  } catch (_) {
    return '';
  }
}

export function decodeBase64(str: string) {
  if (!isStringBase64(str)) {
    return str;
  }

  try {
    return Buffer.from(str, 'base64').toString('utf8');
  } catch (_) {
    return str;
  }
}

// login and native auth tokens encode their parts as base64url, without padding
export function decodeBase64Url(str: string) {
  if (!str) {
    return str;
  }

  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(
    base64.length + ((4 - (base64.length % 4)) % 4),
    '='
  );

  if (!isStringBase64(padded)) {
    return str;
  }

  return Buffer.from(padded, 'base64').toString('utf8');
}
