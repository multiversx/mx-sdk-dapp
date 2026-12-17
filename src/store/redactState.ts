import { StoreType } from './store.types';

// actions whose payload carries the login token or the native auth request headers
const REDACTED_ACTION_TYPES = [
  'setTokenLogin',
  'setTokenLoginSignature',
  'setNativeAuthConfig'
];

export const redactState = (
  state: StoreType,
  { keepTokenLogin }: { keepTokenLogin: boolean }
) => {
  const { extraRequestHeaders: _headers, ...nativeAuthConfig } =
    state.config?.nativeAuthConfig ?? {};

  return {
    ...state,
    config: state.config?.nativeAuthConfig
      ? { ...state.config, nativeAuthConfig }
      : state.config,
    loginInfo: keepTokenLogin
      ? state.loginInfo
      : { ...state.loginInfo, tokenLogin: null }
  };
};

export const redactDevtoolsState = (state: StoreType) =>
  redactState(state, { keepTokenLogin: false });

export const redactDevtoolsAction = <A extends { type: string }>(action: A) =>
  REDACTED_ACTION_TYPES.includes(action?.type) ? { type: action.type } : action;
