import { Transaction, TransactionComputer } from 'lib/sdkCore';
import { getAccount } from 'methods/account/getAccount';
import { getUsesAccountGuardian } from 'providers/strategies/helpers/signTransactions/helpers/guardTransactions/getUsesAccountGuardian';
import { networkSelector } from 'store/selectors/networkSelectors';
import { getState } from 'store/store';
import { getCrossWindowProvider } from './getCrossWindowProvider';
import { getTransactionsNeedGuardianSigning } from './getTransactionsNeedGuardianSigning';

const transactionComputer = new TransactionComputer();

const toHex = (bytes?: Uint8Array) => Buffer.from(bytes ?? []).toString('hex');

const isSameTransaction = (requested: Transaction, guarded?: Transaction) =>
  guarded != null &&
  toHex(transactionComputer.computeBytesForSigning(requested)) ===
    toHex(transactionComputer.computeBytesForSigning(guarded)) &&
  toHex(requested.signature) === toHex(guarded.signature);

/*
  Performs guard transactions if needed
*/
export const guardTransactions = async (transactions: Transaction[]) => {
  const { address, isGuarded } = getAccount();

  if (!isGuarded) {
    return transactions;
  }

  const accountTransactions = transactions.filter((transaction) =>
    getUsesAccountGuardian(transaction, address)
  );

  const needs2FAsigning = getTransactionsNeedGuardianSigning({
    isGuarded,
    transactions: accountTransactions
  });

  if (!needs2FAsigning) {
    return transactions;
  }

  const { walletAddress } = networkSelector(getState());

  // the guarded account, also for transactions sent by a contract on its behalf
  const provider = await getCrossWindowProvider({
    address,
    walletUrl: walletAddress
  });

  const guardedTransactions =
    await provider?.guardTransactions(accountTransactions);

  if (!guardedTransactions) {
    return [];
  }

  const isSameBatch =
    guardedTransactions.length === accountTransactions.length &&
    accountTransactions.every((transaction, index) =>
      isSameTransaction(transaction, guardedTransactions[index])
    );

  if (!isSameBatch) {
    throw new Error(
      'The guardian returned other transactions than the ones it was asked to sign'
    );
  }

  if (accountTransactions.length === transactions.length) {
    return guardedTransactions;
  }

  let guardedIndex = 0;

  return transactions.map((transaction) =>
    getUsesAccountGuardian(transaction, address)
      ? guardedTransactions[guardedIndex++]
      : transaction
  );
};
