import { clearOrphanedTokenLogin } from 'methods/initApp/helpers/clearOrphanedTokenLogin';
import { resetInsecureDefaultWarnings } from 'methods/initApp/helpers/flagsConfig';
import {
  setFlagsConfig,
  setNativeAuthConfig
} from 'store/actions/config/configActions';
import { setTokenLogin } from 'store/actions/loginInfo/loginInfoActions';
import { loginAction } from 'store/actions/sharedActions/sharedActions';
import { initStore } from 'store/store';

const STORE_KEY = 'sdk-dapp-store';
const ADDRESS =
  'erd1dm9uxpf5awkn7uhju7zjn9lde0dhahy0qaxqqlu26xcuuw27qqrsqfmej3';

const readPersisted = () => JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}');

const login = () => {
  loginAction({ address: ADDRESS, providerType: 'extension' } as any);
  setTokenLogin({
    loginToken: 'a-login-token',
    signature: 'a-signature',
    nativeAuthToken: 'a-native-auth-token'
  });
};

describe('token persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    initStore(() => localStorage);
  });

  it('persists tokenLogin by default, preserving 5.x behaviour', () => {
    setFlagsConfig({ persistTokenLogin: true });
    login();

    const persisted = readPersisted();

    expect(persisted.state.loginInfo.tokenLogin).toEqual({
      loginToken: 'a-login-token',
      signature: 'a-signature',
      nativeAuthToken: 'a-native-auth-token'
    });
  });

  it('keeps no credential in storage when persistTokenLogin is off', () => {
    setFlagsConfig({ persistTokenLogin: false });
    login();

    const raw = localStorage.getItem(STORE_KEY) ?? '';

    expect(readPersisted().state.loginInfo.tokenLogin).toBeNull();
    expect(raw).not.toContain('a-native-auth-token');
    expect(raw).not.toContain('a-login-token');
    expect(raw).not.toContain('a-signature');
  });

  it('does not store the nativeAuth request headers', async () => {
    setNativeAuthConfig({
      origin: 'https://dapp.example',
      gatewayUrl: 'https://gateway.example',
      extraRequestHeaders: { 'x-api-key': 'a-secret-key' }
    });

    const raw = localStorage.getItem(STORE_KEY) ?? '';
    const { getState } = await import('store/store');

    expect(raw).not.toContain('a-secret-key');
    expect(readPersisted().state.config.nativeAuthConfig.gatewayUrl).toBe(
      'https://gateway.example'
    );
    expect(getState().config.nativeAuthConfig?.extraRequestHeaders).toEqual({
      'x-api-key': 'a-secret-key'
    });
  });

  it('still exposes the token in memory when it is not persisted', async () => {
    setFlagsConfig({ persistTokenLogin: false });
    login();

    const { tokenLoginSelector } =
      await import('store/selectors/loginInfoSelectors');
    const { getState } = await import('store/store');

    expect(tokenLoginSelector(getState())?.nativeAuthToken).toEqual(
      'a-native-auth-token'
    );
  });

  it('keeps the rest of the persisted state intact', () => {
    setFlagsConfig({ persistTokenLogin: false });
    login();

    expect(readPersisted().state.account.address).toEqual(ADDRESS);
  });

  describe('warning', () => {
    let warnSpy: jest.SpyInstance;

    beforeEach(() => {
      resetInsecureDefaultWarnings();
      warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => null);
    });

    afterEach(() => warnSpy.mockRestore());

    const getWarnings = () =>
      warnSpy.mock.calls.filter(([message]) =>
        String(message).includes('persistTokenLogin')
      );

    it('warns once when the nativeAuth token is persisted', () => {
      setFlagsConfig({ persistTokenLogin: true });
      login();
      login();

      expect(getWarnings()).toHaveLength(1);
    });

    it('does not warn before a token is stored', () => {
      setFlagsConfig({ persistTokenLogin: true });
      loginAction({ address: ADDRESS, providerType: 'extension' } as any);

      expect(getWarnings()).toHaveLength(0);
    });

    it('does not warn when the token is not persisted', () => {
      setFlagsConfig({ persistTokenLogin: false });
      login();

      expect(getWarnings()).toHaveLength(0);
    });
  });

  describe('a login that never completed', () => {
    beforeEach(() => {
      jest.spyOn(console, 'warn').mockImplementation(() => null);
    });

    afterEach(() => jest.restoreAllMocks());

    it('removes a stored token without a logged in account', () => {
      setFlagsConfig({ persistTokenLogin: true });
      setTokenLogin({
        loginToken: 'a-login-token',
        signature: 'a-signature',
        nativeAuthToken: 'a-native-auth-token'
      });

      // a new page restores the stored state
      initStore(() => localStorage);
      clearOrphanedTokenLogin();

      const raw = localStorage.getItem(STORE_KEY) ?? '';

      expect(raw).not.toContain('a-native-auth-token');
      expect(raw).not.toContain('a-login-token');
      expect(raw).not.toContain('a-signature');
    });

    it('keeps the token of a logged in account', () => {
      setFlagsConfig({ persistTokenLogin: true });
      login();

      initStore(() => localStorage);
      clearOrphanedTokenLogin();

      expect(readPersisted().state.loginInfo.tokenLogin?.nativeAuthToken).toBe(
        'a-native-auth-token'
      );
    });
  });
});
