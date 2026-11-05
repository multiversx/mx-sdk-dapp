const BLOCK_HASH_REGEX = /^[0-9a-f]{64}$/i;

const encodeOrigin = (origin: string) =>
  Buffer.from(origin, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');

// a native auth signature covers `${address}${loginToken}`, and a login token has 4 dot-separated parts
export const isLoginTokenMessage = (
  message: unknown,
  address?: string
): message is string => {
  if (typeof message !== 'string') {
    return false;
  }

  if (address && message.startsWith(address)) {
    return message.slice(address.length).split('.').length >= 4;
  }

  const parts = message.split('.');

  return parts.length >= 4 && BLOCK_HASH_REGEX.test(parts[1]);
};

export const isLoginTokenMessageForOrigin = ({
  address,
  message,
  origin
}: {
  address: string;
  message: unknown;
  origin: string;
}) => {
  if (!isLoginTokenMessage(message, address)) {
    return false;
  }

  const [addressWithEncodedOrigin] = message.split('.');

  return addressWithEncodedOrigin === `${address}${encodeOrigin(origin)}`;
};
