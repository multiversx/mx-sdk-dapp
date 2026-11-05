import { decodeNativeAuthToken } from 'services/nativeAuth/helpers/decodeNativeAuthToken';
import { getTokenExpiration } from 'services/nativeAuth/methods/getTokenExpiration';

type TokenExtraInfoType = {
  timestamp?: number;
  multisig?: string;
  impersonate?: string;
};

export const isAccessTokenForLogin = ({
  accessToken,
  address,
  origin,
  loginTokens = [],
  accountAddress = address
}: {
  accessToken?: string;
  address: string;
  origin?: string;
  loginTokens?: string[];
  accountAddress?: string;
}) => {
  const decodedToken = decodeNativeAuthToken(accessToken);

  if (!decodedToken) {
    return false;
  }

  if (decodedToken.address !== address || decodedToken.origin !== origin) {
    return false;
  }

  const extraInfo = decodedToken.extraInfo as TokenExtraInfoType | undefined;

  if (!extraInfo?.timestamp) {
    return false;
  }

  if (loginTokens.length > 0 && !loginTokens.includes(decodedToken.body)) {
    return false;
  }

  const tokenAccount =
    extraInfo.multisig || extraInfo.impersonate || decodedToken.address;

  if (tokenAccount !== accountAddress) {
    return false;
  }

  return !getTokenExpiration(accessToken).isExpired;
};
