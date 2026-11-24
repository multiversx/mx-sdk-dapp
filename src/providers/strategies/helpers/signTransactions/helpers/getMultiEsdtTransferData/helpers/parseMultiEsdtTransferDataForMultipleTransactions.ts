import type { Transaction } from 'lib/sdkCore';

import { TransactionTypesEnum } from 'types/enums.types';
import {
  MultiSignTransactionType,
  TransactionDataTokenType,
  TransactionsDataTokensType
} from 'types/transactions.types';
import { decodeBase64 } from 'utils/decoders/base64Utils';
import { getTokenFromData } from 'utils/transactions/getInterpretedTransaction/helpers/getTokenFromData';
import { getMultiEsdtTransferParseResult } from './parseMultiEsdtTransferData';

const TOKEN_TRANSFER_FUNCTIONS: string[] = [
  TransactionTypesEnum.ESDTTransfer,
  TransactionTypesEnum.ESDTNFTTransfer,
  TransactionTypesEnum.ESDTNFTBurn,
  TransactionTypesEnum.MultiESDTNFTTransfer
];

const callsTokenTransfer = (data: string) =>
  TOKEN_TRANSFER_FUNCTIONS.includes(data.split('@')[0]);

export function parseMultiEsdtTransferDataForMultipleTransactions({
  transactions
}: {
  transactions?: Transaction[];
}) {
  const allTransactions: MultiSignTransactionType[] = [];
  const parsedTransactionsByDataField: TransactionsDataTokensType = {};

  if (!transactions || transactions.length === 0) {
    return {
      allTransactions,
      parsedTransactionsByDataField
    };
  }

  transactions.forEach((transaction, transactionIndex) => {
    const plainTransaction = transaction.toPlainObject();
    const txData = decodeBase64(plainTransaction?.data ?? '');
    const { transactions: multiTxs } = getMultiEsdtTransferParseResult(txData);

    if (multiTxs.length > 0) {
      multiTxs.forEach((trx, idx) => {
        const isLastView = idx === multiTxs.length - 1;

        const tokenInfo: TransactionDataTokenType = {
          tokenId: trx.token ? trx.token : '',
          amount: trx.amount ? trx.amount : '',
          type: trx.type,
          nonce: trx.nonce ? trx.nonce : '',
          multiTxData: trx.data,
          receiver: trx.receiver
        };

        parsedTransactionsByDataField[trx.data] = tokenInfo;

        allTransactions.push({
          transaction,
          multiTxData: trx.data,
          transactionIndex: idx,
          needsSigning: isLastView,
          tokenInfo
        });
      });

      return;
    }

    const { tokenId, amount, receiver, collection, nonce } =
      getTokenFromData(txData);

    const tokenInfo: TransactionDataTokenType = {
      // the nft nonce is kept apart, as for multi-transfers
      tokenId: collection && nonce ? collection : tokenId,
      amount,
      receiver: receiver ?? transaction.receiver.toBech32(),
      ...(collection && nonce ? { nonce } : {})
    };

    if (tokenId) {
      parsedTransactionsByDataField[txData] = {
        tokenId,
        amount,
        receiver: tokenInfo.receiver
      };
    }

    allTransactions.push({
      transaction,
      transactionIndex,
      multiTxData: txData,
      needsSigning: true,
      tokenInfo,
      ...(!tokenId && callsTokenTransfer(txData)
        ? { hasUndecodedTransfer: true }
        : {})
    });
  });

  return {
    allTransactions,
    parsedTransactionsByDataField
  };
}
