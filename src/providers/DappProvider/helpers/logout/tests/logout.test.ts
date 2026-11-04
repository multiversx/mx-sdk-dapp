import { logout } from '../logout';

const mockGetFlagsConfig = jest.fn();
const mockLogoutAction = jest.fn();

jest.mock('methods/initApp/helpers/getFlagsConfig', () => ({
  getFlagsConfig: () => mockGetFlagsConfig()
}));

jest.mock('store/actions/sharedActions/sharedActions', () => ({
  logoutAction: () => mockLogoutAction()
}));

jest.mock('methods/account/getAddress', () => ({
  getAddress: () => 'erd1qqq'
}));

jest.mock('methods/initApp/websocket/registerWebsocket', () => ({
  websocketManager: { closeConnectionRef: jest.fn() }
}));

jest.mock('constants/window.constants', () => ({
  safeWindow: { localStorage: undefined }
}));

jest.mock('providers/helpers/emptyProvider', () => ({
  emptyProvider: { logout: jest.fn() }
}));

const mockSetAccountProvider = jest.fn();

jest.mock('providers/helpers/accountProvider', () => ({
  setAccountProvider: (provider: unknown) => mockSetAccountProvider(provider)
}));

jest.mock('managers/LogoutManager/LogoutManager', () => ({
  LogoutManager: { getInstance: () => ({ stop: jest.fn() }) }
}));

const makeProvider = (
  logoutImpl: () => Promise<boolean>,
  isInitialized: () => boolean = () => true
) => ({ logout: jest.fn(logoutImpl), isInitialized }) as any;

describe('logout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => null);
    jest.spyOn(console, 'warn').mockImplementation(() => null);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('default behaviour', () => {
    beforeEach(() =>
      mockGetFlagsConfig.mockReturnValue({ strictLogout: false })
    );

    it('clears local state and returns the provider result', async () => {
      const result = await logout({
        provider: makeProvider(async () => true)
      });

      expect(result).toBe(true);
      expect(mockLogoutAction).toHaveBeenCalled();
    });

    it('swallows a provider failure, leaving state already cleared', async () => {
      const result = await logout({
        provider: makeProvider(async () => {
          throw new Error('cable unplugged');
        })
      });

      expect(result).toBe(false);
      expect(mockLogoutAction).toHaveBeenCalled();
    });

    it('drops the active provider even when its logout fails', async () => {
      await logout({
        provider: makeProvider(async () => {
          throw new Error('cable unplugged');
        })
      });

      expect(mockSetAccountProvider).toHaveBeenCalledWith(null);
    });
  });

  describe('strictLogout on', () => {
    beforeEach(() =>
      mockGetFlagsConfig.mockReturnValue({ strictLogout: true })
    );

    it('logs the provider out before clearing local state', async () => {
      const callOrder: string[] = [];
      mockLogoutAction.mockImplementation(() => callOrder.push('logoutAction'));
      const provider = makeProvider(async () => {
        callOrder.push('provider.logout');
        return true;
      });

      await expect(logout({ provider })).resolves.toBe(true);
      expect(callOrder).toEqual(['provider.logout', 'logoutAction']);
    });

    it('keeps the session when the provider throws', async () => {
      const provider = makeProvider(async () => {
        throw new Error('cable unplugged');
      });

      await expect(logout({ provider })).rejects.toThrow('cable unplugged');
      expect(mockLogoutAction).not.toHaveBeenCalled();
    });

    it('clears the session when a provider that never initialized fails to log out', async () => {
      const provider = makeProvider(
        async () => {
          throw new Error('Extension provider is not initialised');
        },
        () => false
      );

      await expect(logout({ provider })).resolves.toBe(true);
      expect(mockLogoutAction).toHaveBeenCalled();
    });

    it('clears the session when the provider throws before it has an instance', async () => {
      const provider = {
        logout: jest.fn(() => {
          throw new Error('Provider is not initialized');
        }),
        isInitialized: () => {
          throw new Error('Provider is not initialized');
        }
      } as any;

      await expect(logout({ provider })).resolves.toBe(true);
      expect(mockLogoutAction).toHaveBeenCalled();
    });

    it('keeps the session when the provider reports failure', async () => {
      const provider = makeProvider(async () => false);

      await expect(logout({ provider })).rejects.toThrow(
        'Provider logout did not succeed'
      );
      expect(mockLogoutAction).not.toHaveBeenCalled();
    });

    it('clears local state first when asked, while the provider is still pending', async () => {
      // e.g. a wallet popup waiting for a click that never comes
      const provider = makeProvider(() => new Promise<boolean>(() => null));

      logout({
        provider,
        options: {
          shouldBroadcastLogoutAcrossTabs: true,
          clearLocalSessionFirst: true
        }
      });
      await Promise.resolve();

      expect(mockLogoutAction).toHaveBeenCalled();
      expect(provider.logout).toHaveBeenCalled();
    });
  });

  it('clears the session when strict logout runs without an initialized provider', async () => {
    mockGetFlagsConfig.mockReturnValue({ strictLogout: true });
    const { emptyProvider } = jest.requireMock(
      'providers/helpers/emptyProvider'
    );

    await expect(logout({ provider: emptyProvider })).resolves.toBe(true);

    expect(mockLogoutAction).toHaveBeenCalled();
    expect(emptyProvider.logout).not.toHaveBeenCalled();
  });
});
