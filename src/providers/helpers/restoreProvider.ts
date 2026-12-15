import { isMobileWebview } from 'lib/sdkWebviewProvider';
import { warnInsecureDefault } from 'methods/initApp/helpers/flagsConfig';
import type { DappProvider } from 'providers/DappProvider/DappProvider';
import {
  ProviderBaseType,
  ProviderTypeEnum
} from 'providers/types/providerFactory.types';
import {
  addressSelector,
  signerAddressSelector
} from 'store/selectors/accountSelectors';
import { providerSettingsSelector } from 'store/selectors/configSelectors';
import { providerTypeSelector } from 'store/selectors/loginInfoSelectors';
import { getState } from 'store/store';
import { getIsInIframe } from 'utils/window/getIsInIframe';
import { setAccountProvider } from './accountProvider';
import { ProviderFactory } from '../ProviderFactory';

const getProviderAddress = async (provider: DappProvider) => {
  // reading the Ledger address talks to the device
  if (provider.getType() === ProviderTypeEnum.ledger) {
    return undefined;
  }

  try {
    return (await provider.getProvider().getAddress())?.toLowerCase();
  } catch {
    return undefined;
  }
};

const ensureSameAccount = async (provider: DappProvider) => {
  const state = getState();
  const address = addressSelector(state);

  if (!address) {
    return;
  }

  const providerAddress = await getProviderAddress(provider);

  if (!providerAddress) {
    return;
  }

  const sessionAddresses = [address, signerAddressSelector(state)]
    .filter(Boolean)
    .map((sessionAddress) => sessionAddress.toLowerCase());

  if (!sessionAddresses.includes(providerAddress)) {
    throw new Error(
      'The restored provider is connected to another account than the stored session'
    );
  }
};

export async function restoreProvider() {
  const isMobileView = isMobileWebview();
  const isInIframe = getIsInIframe();
  const providerType = providerTypeSelector(getState());

  if (
    isInIframe &&
    !isMobileView &&
    !providerSettingsSelector(getState())?.webviewParentOrigins?.length
  ) {
    warnInsecureDefault(
      'webviewParentOrigins',
      'This dApp runs in a frame and accepts the webview login of any parent page.',
      'Set `providers.settings.webviewParentOrigins` in initApp to the origins allowed to embed it.'
    );
  }

  let type =
    isInIframe || isMobileView ? ProviderTypeEnum.webview : providerType;

  const isBaseProvider = Object.values(ProviderTypeEnum).includes(
    providerType as ProviderBaseType
  );
  // Check if provider exist and is not base
  const isCustomProvider = providerType && !isBaseProvider;

  // Prioritize customProvider if it serves as a provider inside an iframe
  if (isCustomProvider) {
    type = providerType;
  }

  if (!type) {
    return;
  }

  let provider = await ProviderFactory.create({
    type
  });

  if (!provider) {
    throw new Error('Provider not found');
  }

  // in an iframe whose parent did not complete the handshake, keep the provider the session was made with
  const shouldKeepStoredProvider =
    type === ProviderTypeEnum.webview &&
    !isMobileView &&
    !provider.isInitialized() &&
    Boolean(providerType) &&
    providerType !== ProviderTypeEnum.webview;

  if (shouldKeepStoredProvider && providerType) {
    type = providerType;
    provider = await ProviderFactory.create({ type });

    if (!provider) {
      throw new Error('Provider not found');
    }
  }

  /*
    Check if the app is running in webview and the provider is already initialized.
    - true: the app is embedded within another dApp (e.g., inside an iframe) and perform login using the provider.
    - false: the parent is not a dApp and proceed with initializing the current app as a standalone iframe.
  */
  const shouldStartWebviewLogin =
    isMobileView ||
    (type === ProviderTypeEnum.webview && provider.isInitialized());

  if (shouldStartWebviewLogin) {
    try {
      await provider.login();
    } catch (error) {
      console.warn('Failed to login with provider', provider.getType(), error);
    }
  } else {
    await ensureSameAccount(provider);
  }

  setAccountProvider(provider);
}
