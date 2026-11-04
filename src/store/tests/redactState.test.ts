import { redactDevtoolsAction, redactDevtoolsState } from '../redactState';

const state = {
  loginInfo: {
    providerType: 'extension',
    tokenLogin: { loginToken: 'token', nativeAuthToken: 'bearer' }
  },
  config: {
    nativeAuthConfig: {
      origin: 'https://dapp.example',
      extraRequestHeaders: { Authorization: 'Bearer secret' }
    }
  }
} as any;

describe('redactDevtoolsState', () => {
  it('leaves out the login token and the native auth request headers', () => {
    const redacted = redactDevtoolsState(state);

    expect(redacted.loginInfo.tokenLogin).toBeNull();
    expect(redacted.loginInfo.providerType).toBe('extension');
    expect(redacted.config.nativeAuthConfig).toEqual({
      origin: 'https://dapp.example'
    });
  });

  it('does not change the store state', () => {
    redactDevtoolsState(state);

    expect(state.loginInfo.tokenLogin.nativeAuthToken).toBe('bearer');
  });
});

describe('redactDevtoolsAction', () => {
  it.each(['setTokenLogin', 'setTokenLoginSignature', 'setNativeAuthConfig'])(
    'drops the payload of %s',
    (type) => {
      expect(
        redactDevtoolsAction({ type, payload: { value: 'bearer' } })
      ).toEqual({ type });
    }
  );

  it('keeps other actions as they are', () => {
    const action = { type: 'loginAction', payload: { value: 'erd1' } };

    expect(redactDevtoolsAction(action)).toBe(action);
  });
});
