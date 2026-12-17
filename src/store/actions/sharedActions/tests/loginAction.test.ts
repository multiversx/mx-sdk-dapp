import { signerAddressSelector } from 'store/selectors/accountSelectors';
import { getState, getStore, initStore } from 'store/store';
import { loginAction, logoutAction } from '../sharedActions';

const address =
  'erd1dm9uxpf5awkn7uhju7zjn9lde0dhahy0qaxqqlu26xcuuw27qqrsqfmej3';
const multisigAddress =
  'erd1qqqqqqqqqqqqqpgqp699jngundfqw07d8jzkepucvpzush6k3wvqyc44rx';

describe('loginAction', () => {
  beforeEach(() => {
    initStore();
  });

  it('records the logged in address as the signer by default', () => {
    loginAction({ address, providerType: 'extension' });

    expect(getState().account.address).toBe(address);
    expect(signerAddressSelector(getState())).toBe(address);
  });

  it('keeps the signer apart from the account it logged in for', () => {
    loginAction({
      address: multisigAddress,
      providerType: 'crossWindow',
      signerAddress: address
    });

    expect(getState().account.address).toBe(multisigAddress);
    expect(signerAddressSelector(getState())).toBe(address);
  });

  const addSessionData = () =>
    getStore().setState((state) => {
      state.transactions = { session: { status: 'sent' } } as any;
      state.toasts.customToasts = [{ toastId: 'toast' }] as any;
    });

  it('drops the transactions and toasts of another account', () => {
    loginAction({ address, providerType: 'extension' });
    addSessionData();

    loginAction({ address: multisigAddress, providerType: 'extension' });

    expect(getState().transactions).toEqual({});
    expect(getState().toasts.customToasts).toEqual([]);
  });

  it('keeps the transactions and toasts when the same account logs in again', () => {
    loginAction({ address, providerType: 'extension' });
    addSessionData();

    loginAction({ address, providerType: 'extension' });

    expect(Object.keys(getState().transactions)).toEqual(['session']);
    expect(getState().toasts.customToasts).toHaveLength(1);
  });

  it('clears the signer on logout', () => {
    loginAction({ address, providerType: 'extension' });
    logoutAction();

    expect(signerAddressSelector(getState())).toBe('');
  });
});
