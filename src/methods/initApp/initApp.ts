import { safeWindow } from 'constants/window.constants';
import { defineCustomElements } from 'lib/sdkDappUi';
import { LogoutManager } from 'managers/LogoutManager/LogoutManager';
import { ToastManager } from 'managers/ToastManager';
import { registerDefaultCallbacks } from 'managers/TransactionManager/helpers/sessionCallbacks';
import { clearOrphanedTokenLogin } from 'methods/initApp/helpers/clearOrphanedTokenLogin';
import {
  resolveFlagsConfig,
  warnInsecureDefault
} from 'methods/initApp/helpers/flagsConfig';
import { validateRehydratedSession } from 'methods/initApp/helpers/validateRehydratedSession';
import { listenForLogoutAcrossTabs } from 'providers/DappProvider/helpers/logout/listenForLogoutAcrossTabs';
import { clearLocalSession } from 'providers/DappProvider/helpers/logout/logout';
import { restoreProvider } from 'providers/helpers/restoreProvider';
import { validateCustomProviders } from 'providers/helpers/validateCustomProviders';
import { ProviderFactory } from 'providers/ProviderFactory';
import { ICustomProvider } from 'providers/types/providerFactory.types';
import { getDefaultNativeAuthConfig } from 'services/nativeAuth/methods/getDefaultNativeAuthConfig';
import { NativeAuthConfigType } from 'services/nativeAuth/nativeAuth.types';
import {
  setNativeAuthConfig,
  setFlagsConfig,
  setWalletConnectConfig,
  setProviderSettings
} from 'store/actions/config/configActions';
import { initializeNetwork } from 'store/actions/network/initializeNetwork';
import { setNetworkConfig } from 'store/actions/network/networkActions';
import {
  deferSessionExpiryCheck,
  resumeSessionExpiryCheck
} from 'store/middleware/logoutMiddleware';
import { chainIdSelector } from 'store/selectors/networkSelectors';
import { defaultStorageCallback } from 'store/storage';
import { getState, initStore } from 'store/store';
import { ThemesEnum } from 'types/theme.types';
import { refreshAccount } from 'utils/account/refreshAccount';
import { switchTheme } from 'utils/visual/switchTheme';
import { InitAppType } from './initApp.types';
import { getIsLoggedIn } from '../account/getIsLoggedIn';
import { setGasStationMetadata } from './gasStationMetadata/setGasStationMetadata';
import {
  waitForLateStoreRehydration,
  waitForStoreRehydration
} from './helpers/waitForStoreRehydration';
import { getAccount } from '../account/getAccount';
import { trackTransactions } from '../trackTransactions/trackTransactions';
import { registerWebsocketListener } from './websocket/registerWebsocket';

const defaultInitAppProps = {
  storage: {
    getStorageCallback: defaultStorageCallback
  }
};

/**
 * Flag indicating whether the app has already been initialized.
 *
 * Prevents repeated initialization steps such as provider restoration,
 * websocket listener registration, and transaction tracking setup.
 * This ensures that multiple calls to `initApp` do not cause duplicated
 * subscriptions or side effects.
 *
 * @internal
 */
let isAppInitialized = false;
let initPromise: Promise<void> | null = null;

/**
 * Reset the initialization state. Used primarily for testing.
 * @internal
 */
export function resetInitAppState() {
  isAppInitialized = false;
  initPromise = null;
}

/**
 * Initializes the dApp with the given configuration.
 * @param props - The configuration for the dApp initialization.
 *
 * @example
 * ```ts
   initApp({
      nativeAuth: true,
      environment: EnvironmentsEnum.devnet
   });
 *  ```
 * */
export function initApp(props: InitAppType): Promise<void> {
  if (!initPromise) {
    initPromise = runInitApp(props).finally(() => {
      initPromise = null;
    });
  }

  return initPromise;
}

const getWindowProviders = (): ICustomProvider[] => {
  const providers = (safeWindow as any)?.multiversx?.providers;

  if (!Array.isArray(providers)) {
    return [];
  }

  return providers.filter(
    (provider) =>
      provider != null &&
      typeof provider === 'object' &&
      typeof provider.type === 'string'
  );
};

// runs during bootstrap, before the store is guaranteed to be populated
const getStoredChainId = () => {
  try {
    return chainIdSelector(getState());
  } catch {
    return undefined;
  }
};

async function startLoggedInSession(shouldStart: boolean) {
  if (!shouldStart || !getIsLoggedIn()) {
    return;
  }

  await refreshAccount();
  await registerWebsocketListener(getAccount().address);
  trackTransactions();
  LogoutManager.getInstance().init();
}

async function restoreProviderSafely() {
  try {
    await restoreProvider();
    return true;
  } catch (error) {
    console.error(
      '[sdk-dapp] Could not restore the provider of the stored session, clearing it.',
      error
    );
    clearLocalSession();
    return false;
  }
}

async function runInitApp({
  storage = defaultInitAppProps.storage,
  dAppConfig,
  customProviders
}: InitAppType) {
  const defaultTheme = dAppConfig?.theme ?? ThemesEnum.dark;
  await defineCustomElements();

  switchTheme(defaultTheme);

  const { getStorageCallback } = storage;
  const flags = resolveFlagsConfig(dAppConfig?.flags);
  let lateRehydration: Promise<void> | null = null;

  // Managers keep the store they subscribed to, so it is created once
  if (!isAppInitialized) {
    // an expired stored session is logged out once its provider is restored;
    // if init fails before that, the check waits for the next initApp call
    if (flags.enforceSessionExpiry) {
      deferSessionExpiryCheck();
    }

    const store = initStore(getStorageCallback);

    const isHydrated = await waitForStoreRehydration({
      store,
      getStorageCallback
    });

    if (isHydrated === false) {
      lateRehydration = waitForLateStoreRehydration(store);
    }
  }

  setFlagsConfig(dAppConfig?.flags);

  const storedChainId = getStoredChainId();

  const network = await initializeNetwork({
    customNetworkConfig: dAppConfig.network,
    environment: dAppConfig.environment
  });
  const { apiAddress } = network;

  let nativeAuthConfig: NativeAuthConfigType | null = null;

  if (dAppConfig?.nativeAuth) {
    nativeAuthConfig =
      typeof dAppConfig.nativeAuth === 'boolean' &&
      dAppConfig.nativeAuth === true
        ? getDefaultNativeAuthConfig({ apiAddress })
        : getDefaultNativeAuthConfig(dAppConfig.nativeAuth);
  }

  setNativeAuthConfig(nativeAuthConfig);
  setWalletConnectConfig(dAppConfig?.providers?.walletConnect ?? null);
  setProviderSettings(dAppConfig?.providers?.settings ?? null);

  registerDefaultCallbacks({
    onSuccess: dAppConfig.transactionTracking?.onSuccess,
    onFail: dAppConfig.transactionTracking?.onFail
  });

  if (!isAppInitialized) {
    validateRehydratedSession({ nativeAuthConfig, storedChainId });
    clearOrphanedTokenLogin();
  }

  const isLoggedIn = getIsLoggedIn();
  const account = getAccount();
  const toastManager = ToastManager.getInstance();
  await toastManager.init({
    successfulToastLifetime:
      dAppConfig.transactionTracking?.successfulToastLifetime
  });

  const { strictProviderRegistration } = flags;

  const windowProviders = getWindowProviders();

  if (!strictProviderRegistration && windowProviders.length > 0) {
    warnInsecureDefault(
      'strictProviderRegistration',
      `${windowProviders.length} custom provider(s) were registered through the ` +
        '`window.multiversx.providers` global, which is ignored once this flag is ' +
        'on. Pass them in `customProviders` instead.'
    );
  }

  const usedProviders: ICustomProvider[] = [
    ...(customProviders || []),
    ...(strictProviderRegistration ? [] : windowProviders)
  ];

  // validated first, so an invalid entry does not hide a valid one of the same type
  const registeredProviders = strictProviderRegistration
    ? validateCustomProviders(usedProviders)
    : usedProviders;

  ProviderFactory.customProviders = registeredProviders.filter(
    (provider, index, arr) =>
      index === arr.findIndex((item) => item.type === provider.type)
  );

  // the stored state arrived after init went on without it and was merged over this run's config
  const handleLateRehydration = async () => {
    const lateStoredChainId = getStoredChainId();

    setFlagsConfig(dAppConfig?.flags);
    setNetworkConfig(network);
    setNativeAuthConfig(nativeAuthConfig);
    setWalletConnectConfig(dAppConfig?.providers?.walletConnect ?? null);
    setProviderSettings(dAppConfig?.providers?.settings ?? null);

    validateRehydratedSession({
      nativeAuthConfig,
      storedChainId: lateStoredChainId
    });
    clearOrphanedTokenLogin();

    const isProviderRestored = await restoreProviderSafely();
    await startLoggedInSession(isProviderRestored);
  };

  if (!isAppInitialized) {
    listenForLogoutAcrossTabs(clearLocalSession);

    const isProviderRestored = await restoreProviderSafely();
    resumeSessionExpiryCheck();
    await startLoggedInSession(isLoggedIn && isProviderRestored);

    lateRehydration
      ?.then(handleLateRehydration)
      .catch((error) =>
        console.error('[sdk-dapp] Could not apply the restored state.', error)
      );
  }

  if (account?.shard != null) {
    await setGasStationMetadata({
      shard: Number(account.shard),
      apiAddress
    });
  }

  isAppInitialized = true;
}
