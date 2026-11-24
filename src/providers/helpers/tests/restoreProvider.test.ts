import { isMobileWebview } from 'lib/sdkWebviewProvider';
import { resetInsecureDefaultWarnings } from 'methods/initApp/helpers/flagsConfig';
import { ProviderTypeEnum } from 'providers/types/providerFactory.types';
import { providerTypeSelector } from 'store/selectors/loginInfoSelectors';
import { getState } from 'store/store';
import { getIsInIframe } from 'utils/window/getIsInIframe';
import { ProviderFactory } from '../../ProviderFactory';
import { setAccountProvider } from '../accountProvider';
import { restoreProvider } from '../restoreProvider';

jest.mock('lib/sdkWebviewProvider');
jest.mock('utils/window/getIsInIframe');
jest.mock('store/store');
jest.mock('store/selectors/loginInfoSelectors');
jest.mock('../accountProvider');
jest.mock('../../ProviderFactory');

describe('restoreProvider tests', () => {
  let mockProvider: any;

  beforeEach(() => {
    jest.resetAllMocks();

    (getState as jest.Mock).mockReturnValue({
      account: { address: '' },
      config: { settings: null }
    });
    (isMobileWebview as jest.Mock).mockReturnValue(false);
    (getIsInIframe as jest.Mock).mockReturnValue(false);

    mockProvider = createProvider(ProviderTypeEnum.extension);
  });

  const storedAddress =
    'erd1qyu5wthldzr8wx5c9ucg8kjagg0jfs53s8nr3zpz3hypefsdd8ssycr6th';
  const otherAddress =
    'erd1spyavw0956vq68xj8y4tenjpq2wd5a9p2c6j8gsz7ztyrnpxrruqzu66jx';

  function createProvider(
    type: string,
    { address = storedAddress, isInitialized = false } = {}
  ) {
    return {
      login: jest.fn().mockResolvedValue(undefined),
      isInitialized: jest.fn().mockReturnValue(isInitialized),
      getType: jest.fn().mockReturnValue(type),
      getProvider: () => ({ getAddress: async () => address })
    };
  }

  const storeSession = (
    account: Record<string, string>,
    settings: Record<string, unknown> | null = null
  ) =>
    (getState as jest.Mock).mockReturnValue({ account, config: { settings } });

  it('should return early when provider type is null', async () => {
    (providerTypeSelector as jest.Mock).mockReturnValue(null);

    await restoreProvider();

    expect(ProviderFactory.create).not.toHaveBeenCalled();
    expect(setAccountProvider).not.toHaveBeenCalled();
  });

  it('should successfully restore base provider without login', async () => {
    (providerTypeSelector as jest.Mock).mockReturnValue(
      ProviderTypeEnum.extension
    );
    (ProviderFactory.create as jest.Mock).mockResolvedValue(mockProvider);

    await restoreProvider();

    expect(ProviderFactory.create).toHaveBeenCalledWith({
      type: ProviderTypeEnum.extension
    });
    expect(mockProvider.login).not.toHaveBeenCalled();
    expect(setAccountProvider).toHaveBeenCalledWith(mockProvider);
  });

  it('should call login when in webview scenario', async () => {
    (providerTypeSelector as jest.Mock).mockReturnValue(
      ProviderTypeEnum.webview
    );
    (isMobileWebview as jest.Mock).mockReturnValue(true);
    mockProvider.isInitialized = jest.fn().mockReturnValue(true);
    (ProviderFactory.create as jest.Mock).mockResolvedValue(mockProvider);

    await restoreProvider();

    expect(ProviderFactory.create).toHaveBeenCalledWith({
      type: ProviderTypeEnum.webview
    });
    expect(mockProvider.login).toHaveBeenCalled();
    expect(setAccountProvider).toHaveBeenCalledWith(mockProvider);
  });

  describe('stored account', () => {
    beforeEach(() => {
      (providerTypeSelector as jest.Mock).mockReturnValue(
        ProviderTypeEnum.walletConnect
      );
    });

    it('restores a provider connected to the stored account', async () => {
      storeSession({ address: storedAddress });
      const provider = createProvider(ProviderTypeEnum.walletConnect);
      (ProviderFactory.create as jest.Mock).mockResolvedValue(provider);

      await restoreProvider();

      expect(setAccountProvider).toHaveBeenCalledWith(provider);
    });

    it('refuses a provider connected to another account', async () => {
      storeSession({ address: storedAddress });
      (ProviderFactory.create as jest.Mock).mockResolvedValue(
        createProvider(ProviderTypeEnum.walletConnect, {
          address: otherAddress
        })
      );

      await expect(restoreProvider()).rejects.toThrow('another account');
      expect(setAccountProvider).not.toHaveBeenCalled();
    });

    it('accepts the signer of a session opened for another account', async () => {
      storeSession({ address: otherAddress, signerAddress: storedAddress });
      const provider = createProvider(ProviderTypeEnum.walletConnect);
      (ProviderFactory.create as jest.Mock).mockResolvedValue(provider);

      await restoreProvider();

      expect(setAccountProvider).toHaveBeenCalledWith(provider);
    });

    it('does not ask a Ledger device for its address', async () => {
      (providerTypeSelector as jest.Mock).mockReturnValue(
        ProviderTypeEnum.ledger
      );
      storeSession({ address: storedAddress });
      const provider = createProvider(ProviderTypeEnum.ledger, {
        address: otherAddress
      });
      (ProviderFactory.create as jest.Mock).mockResolvedValue(provider);

      await restoreProvider();

      expect(setAccountProvider).toHaveBeenCalledWith(provider);
    });
  });

  describe('in an iframe', () => {
    beforeEach(() => {
      (getIsInIframe as jest.Mock).mockReturnValue(true);
      storeSession({ address: storedAddress });
    });

    it('keeps the stored provider when the parent does not answer the handshake', async () => {
      (providerTypeSelector as jest.Mock).mockReturnValue(
        ProviderTypeEnum.extension
      );
      const extensionProvider = createProvider(ProviderTypeEnum.extension);
      (ProviderFactory.create as jest.Mock)
        .mockResolvedValueOnce(createProvider(ProviderTypeEnum.webview))
        .mockResolvedValueOnce(extensionProvider);

      await restoreProvider();

      expect(ProviderFactory.create).toHaveBeenLastCalledWith({
        type: ProviderTypeEnum.extension
      });
      expect(setAccountProvider).toHaveBeenCalledWith(extensionProvider);
    });

    it('logs in through the parent when it answers the handshake', async () => {
      (providerTypeSelector as jest.Mock).mockReturnValue(
        ProviderTypeEnum.extension
      );
      const webviewProvider = createProvider(ProviderTypeEnum.webview, {
        isInitialized: true
      });
      (ProviderFactory.create as jest.Mock).mockResolvedValue(webviewProvider);

      await restoreProvider();

      expect(ProviderFactory.create).toHaveBeenCalledTimes(1);
      expect(webviewProvider.login).toHaveBeenCalled();
      expect(setAccountProvider).toHaveBeenCalledWith(webviewProvider);
    });

    describe('parent origins', () => {
      let warnSpy: jest.SpyInstance;

      beforeEach(() => {
        resetInsecureDefaultWarnings();
        warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => null);
        (providerTypeSelector as jest.Mock).mockReturnValue(
          ProviderTypeEnum.extension
        );
        (ProviderFactory.create as jest.Mock).mockResolvedValue(
          createProvider(ProviderTypeEnum.extension)
        );
      });

      afterEach(() => warnSpy.mockRestore());

      const getWarnings = () =>
        warnSpy.mock.calls
          .map(([message]) => String(message))
          .filter((message) => message.includes('webviewParentOrigins'));

      it('warns when no parent origins are set', async () => {
        await restoreProvider();

        expect(getWarnings()).toHaveLength(1);
      });

      it('does not warn when the parent origins are set', async () => {
        storeSession(
          { address: storedAddress },
          { webviewParentOrigins: ['https://hub.example'] }
        );

        await restoreProvider();

        expect(getWarnings()).toHaveLength(0);
      });

      it('does not warn outside a frame', async () => {
        (getIsInIframe as jest.Mock).mockReturnValue(false);

        await restoreProvider();

        expect(getWarnings()).toHaveLength(0);
      });

      it('does not warn in a mobile webview', async () => {
        (isMobileWebview as jest.Mock).mockReturnValue(true);

        await restoreProvider();

        expect(getWarnings()).toHaveLength(0);
      });
    });
  });
});
