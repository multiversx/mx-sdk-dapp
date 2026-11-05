import { getNetworkConfig } from 'methods/network/getNetworkConfig';
import { isAccessTokenForLogin } from 'providers/DappProvider/helpers/login/helpers/isAccessTokenForLogin';
import { IProvider } from 'providers/types/providerFactory.types';
import { nativeAuth } from 'services/nativeAuth';
import { buildNativeAuthConfig } from 'services/nativeAuth/methods/buildNativeAuthConfig';
import { NativeAuthConfigType } from 'services/nativeAuth/nativeAuth.types';
import { setTokenLogin } from 'store/actions/loginInfo/loginInfoActions';
import { accountLogin } from './accountLogin';
import { extractAddressFromToken } from './extractAddressFromToken';
import { getMultisigLoginToken } from './getMultisigLoginToken';

export async function loginWithNativeToken({
  provider,
  nativeAuthConfig,
  token
}: {
  provider: IProvider;
  nativeAuthConfig: NativeAuthConfigType;
  token?: string;
}) {
  const {
    network: { apiAddress }
  } = getNetworkConfig();

  const nativeAuthClient = nativeAuth(nativeAuthConfig);
  let loginToken = token;

  if (!loginToken) {
    loginToken = await nativeAuthClient.initialize({
      noCache: true
    });
  }

  const loginData = await provider.login({
    token: loginToken
  });

  const { address, signature, ...loginResult } = loginData;

  if (!address) {
    console.warn('Login cancelled.');
    return null;
  }

  if (!signature) {
    console.error('Failed to sign login token');
    return null;
  }

  const usedLoginToken = await getMultisigLoginToken({
    loginData,
    nativeAuthConfig,
    loginToken
  });

  const onBehalfOf = loginResult?.multisig ?? loginResult?.impersonate;

  // nativeAuthToken received from hub login
  const accessToken = loginResult?.accessToken;
  const isAccessTokenUsable = isAccessTokenForLogin({
    accessToken,
    address,
    origin: buildNativeAuthConfig(nativeAuthConfig).origin,
    loginTokens: [loginToken, usedLoginToken],
    accountAddress: onBehalfOf ? String(onBehalfOf) : address
  });

  if (accessToken && !isAccessTokenUsable) {
    console.warn(
      '[sdk-dapp] The accessToken returned by the provider does not match this login'
    );
  }

  const nativeAuthToken = isAccessTokenUsable
    ? accessToken
    : nativeAuthClient.getToken({
        address,
        token: usedLoginToken,
        signature
      });

  setTokenLogin({
    loginToken,
    signature,
    nativeAuthToken
  });

  const extractedAddress = await extractAddressFromToken({
    loginToken,
    extraInfoData: {
      multisig: loginResult?.multisig,
      impersonate: loginResult?.impersonate
    },
    address
  });

  await accountLogin({
    address: extractedAddress,
    provider,
    apiAddress,
    signerAddress: address
  });

  return {
    address: extractedAddress,
    signature
  };
}
