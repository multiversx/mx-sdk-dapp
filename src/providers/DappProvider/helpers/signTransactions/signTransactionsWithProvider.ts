import {
  Address,
  Transaction,
  TransactionOptions,
  TransactionVersion
} from 'lib/sdkCore';
import { getAccount } from 'methods/account/getAccount';
import { getUsesAccountGuardian } from 'providers/strategies/helpers/signTransactions/helpers/guardTransactions/getUsesAccountGuardian';
import {
  IProvider,
  ProviderTypeEnum
} from 'providers/types/providerFactory.types';
import { setAccountNonce } from 'store/actions/account/accountActions';
import { chainIdSelector } from 'store/selectors/networkSelectors';
import { getState } from 'store/store';
import { SigningErrorsEnum } from 'types/enums.types';
import {
  getNextReservedNonce,
  releaseNonces,
  reserveNonces
} from 'utils/account/nonceReservations';
import { refreshAccount } from 'utils/account/refreshAccount';
import { computeNonces } from '../computeNonces/computeNonces';

export type SignTransactionsOptionsType = {
  skipGuardian?: boolean;
  // origin shown in the signing panel as the one requesting the signature (defaults to this page)
  origin?: string;
  /**
   * Signs without the signing panel, for this call only. Use it instead of
   * toggling `setIsSigningUiEnabled(false)`, which also hides the panel for
   * any other signing that starts meanwhile.
   */
  skipSigningUi?: boolean;
  callback?: (signedTransactions: Transaction[]) => Promise<Transaction[]>;
};

type SignTransactionsType = {
  provider: IProvider;
  transactions: Transaction[];
  options?: SignTransactionsOptionsType;
};

export async function signTransactionsWithProvider({
  provider,
  transactions,
  options = {}
}: SignTransactionsType): Promise<Transaction[]> {
  const chainId = chainIdSelector(getState());

  if (
    chainId &&
    transactions.some((transaction) => transaction.chainID !== chainId)
  ) {
    console.error(SigningErrorsEnum.chainIdMismatch);
    throw new Error(SigningErrorsEnum.chainIdMismatch);
  }

  await refreshAccount();
  const { address, isGuarded, activeGuardianAddress, nonce } = getAccount();
  const isLedger = provider.getType() === ProviderTypeEnum.ledger;

  const getOwnTransactions = (transactionList: Transaction[]) =>
    transactionList.filter(
      (transaction) => transaction.sender.toBech32() === address
    );

  const getNonces = (transactionList: Transaction[]) =>
    transactionList.map((transaction) => Number(transaction.nonce));

  const ownTransactions = computeNonces({
    latestNonce: Math.max(nonce, getNextReservedNonce(address)),
    transactions: getOwnTransactions(transactions)
  });

  // Hold the nonces while the user signs, so a concurrent signing picks the next ones
  const computedNonces = getNonces(ownTransactions);
  reserveNonces(address, computedNonces);

  const transactionsToSign =
    activeGuardianAddress && isGuarded && !options.skipGuardian
      ? transactions.map((transaction) => {
          if (!getUsesAccountGuardian(transaction, address)) {
            return transaction;
          }

          transaction.version = TransactionVersion.withTxOptions().valueOf();
          transaction.options = TransactionOptions.withOptions({
            guarded: true,
            ...(isLedger ? { hashSign: true } : {})
          }).valueOf();

          transaction.guardian = Address.newFromBech32(activeGuardianAddress);

          return transaction;
        })
      : transactions;

  let signedTransactions: Transaction[] = [];

  try {
    signedTransactions =
      (await provider.signTransactions(transactionsToSign, options)) ?? [];
  } finally {
    releaseNonces(address, computedNonces);
  }

  const signedNonces = getNonces(getOwnTransactions(signedTransactions));
  reserveNonces(address, signedNonces);

  // a signing that finished earlier may have moved the stored nonce further already
  const { address: currentAddress, nonce: currentNonce } = getAccount();

  if (signedNonces.length > 0 && currentAddress === address) {
    setAccountNonce(
      Math.max(Math.max(nonce, ...signedNonces) + 1, currentNonce ?? 0)
    );
  }

  return signedTransactions;
}
