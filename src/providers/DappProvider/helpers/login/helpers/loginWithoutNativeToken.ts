import { getNetworkConfig } from 'methods/network/getNetworkConfig';
import { IProvider } from 'providers/types/providerFactory.types';
import { clearTokenLogin } from 'store/actions/loginInfo/loginInfoActions';
import { accountLogin } from './accountLogin';

export async function loginWithoutNativeToken(provider: IProvider) {
  const {
    network: { apiAddress }
  } = getNetworkConfig();

  const loginResult = await provider.login();

  const address = loginResult?.address || (await provider.getAddress());

  if (!address) {
    throw new Error('Address not found');
  }

  clearTokenLogin();

  await accountLogin({ address, provider, apiAddress });

  return {
    address
  };
}
