import { parseHexNumber, toEvenHex } from 'utils/decoders/decodeHexArgument';

export const getTokenIdentifier = ({
  tokenId,
  nonce
}: {
  tokenId?: string;
  nonce?: string;
}) => {
  if (!tokenId || !nonce) {
    return tokenId ?? '';
  }

  const nonceValue = parseHexNumber(nonce);

  if (nonceValue == null) {
    return `${tokenId}-${nonce}`;
  }

  return `${tokenId}-${toEvenHex(nonceValue)}`;
};
