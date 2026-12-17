import { Address } from 'lib/sdkCore';
import { ProviderType } from 'providers/types/providerFactory.types';
import { resetStore } from 'store/middleware/logoutMiddleware';
import { initialState as initialToastState } from 'store/slices/toast/toastSlice';
import { initialState as initialTransactionsState } from 'store/slices/transactions/transactionsSlice';
import { getStore } from 'store/store';

export const logoutAction = () =>
  getStore().setState(resetStore, false, {
    type: 'logoutAction',
    // @ts-ignore
    payload: {
      value: null
    }
  });
export interface LoginActionPayloadType<T extends ProviderType = ProviderType> {
  address: string;
  providerType: T;
  signerAddress?: string;
}

export const loginAction = ({
  address,
  providerType,
  signerAddress = address
}: LoginActionPayloadType) => {
  getStore().setState(
    (state) => {
      const { account, loginInfo } = state;

      // transactions and toasts belong to the account that was logged in
      if (account.address && account.address !== address) {
        state.transactions = initialTransactionsState;
        state.toasts = initialToastState;
      }

      account.address = address;
      account.publicKey = new Address(address).toHex();
      account.signerAddress = signerAddress;

      if (loginInfo) {
        loginInfo.providerType = providerType;
        // a new login starts a new expiry window
        loginInfo.loginExpiresAt = null;
      }
    },
    false,
    {
      type: 'loginAction',
      // @ts-ignore
      payload: {
        value: { address, providerType, signerAddress }
      }
    }
  );
};
