import { getAccountFromApi } from 'apiCalls/account/getAccountFromApi';
import { getScamAddressData } from 'apiCalls/account/getScamAddressData';
import { Transaction } from 'lib/sdkCore';
import { getEffectiveReceiver } from 'providers/strategies/helpers/signTransactions/helpers/getCommonData/helpers/getEffectiveReceiver';
import { SigningErrorsEnum } from 'types/enums.types';

import {
  MultiSignTransactionType,
  TransactionDataTokenType
} from 'types/transactions.types';
import { getErrorLogDetails } from 'utils/network/getErrorLogDetails';
import { checkIsValidSender } from './checkIsValidSender';
import { getTxInfoByDataField } from './getTxInfoByDataField';
import { isTokenTransfer } from '../../isTokenTransfer';

type ScamInfoType = { type: string; info: string };

// receivers flagged by the api, per api address
const flaggedReceivers = new Map<string, ScamInfoType>();

export const clearFlaggedReceivers = () => flaggedReceivers.clear();

const getRelayer = (transaction: Transaction) =>
  transaction.relayer && !transaction.relayer.isEmpty()
    ? transaction.relayer.toBech32()
    : '';

type ExtractTransactionsInfoType = {
  sender: string;
  address: string;
  // the account that signs when the session is opened for another account
  signerAddress?: string;
  apiAddress: string;
  egldLabel: string;
  parsedTransactionsByDataField: Record<string, TransactionDataTokenType>;
};

export function getExtractTransactionsInfo({
  egldLabel,
  apiAddress,
  sender,
  address,
  signerAddress,
  parsedTransactionsByDataField
}: ExtractTransactionsInfoType) {
  const ownAddresses = [address, signerAddress].filter(Boolean);

  const extractTransactionsInfo = async (
    currentTx: MultiSignTransactionType
  ) => {
    if (currentTx == null) {
      return;
    }

    const senderAccount =
      !sender || sender === address
        ? null
        : await getAccountFromApi({
            address: sender,
            baseURL: apiAddress
          });

    const { transaction, multiTxData, transactionIndex, tokenInfo } = currentTx;
    const dataField = Buffer.from(transaction.data ?? []).toString();
    const transactionTokenInfo =
      tokenInfo ??
      getTxInfoByDataField({
        data: dataField,
        multiTransactionData: multiTxData,
        parsedTransactionsByDataField
      });

    const { tokenId } = transactionTokenInfo;
    const receiver = getEffectiveReceiver(transaction);

    if (sender && sender !== address) {
      // an account that could not be fetched is checked by its address alone
      const isValidSender = checkIsValidSender(
        senderAccount ?? { address: sender },
        address
      );

      if (!isValidSender) {
        console.error(SigningErrorsEnum.senderDifferentThanLoggedInAddress);
        throw new Error(SigningErrorsEnum.senderDifferentThanLoggedInAddress);
      }
    }

    const relayer = getRelayer(transaction);

    // the user's signature would pay the fee of another account's transaction
    if (
      relayer &&
      ownAddresses.includes(relayer) &&
      !ownAddresses.includes(transaction.sender.toBech32())
    ) {
      console.error(SigningErrorsEnum.relayerForDifferentSender);
      throw new Error(SigningErrorsEnum.relayerForDifferentSender);
    }

    const notSender = address !== receiver;
    const receiverKey = `${apiAddress}|${receiver}`;

    if (receiver && notSender && !flaggedReceivers.has(receiverKey)) {
      try {
        const data = await getScamAddressData({
          addressToVerify: receiver,
          baseURL: apiAddress
        });

        if (data?.scamInfo) {
          flaggedReceivers.set(receiverKey, data.scamInfo);
        }
      } catch (error) {
        console.error(
          'Failed checking the receiver address',
          getErrorLogDetails(error)
        );
      }
    }

    const isTokenTransaction = Boolean(
      tokenId && isTokenTransfer({ tokenId, egldLabel })
    );

    return {
      transaction,
      receiver,
      receiverScamInfo: flaggedReceivers.get(receiverKey)?.info || null,
      relayer: relayer || null,
      transactionTokenInfo,
      isTokenTransaction,
      dataField,
      transactionIndex,
      needsSigning: currentTx.needsSigning,
      hasUndecodedTransfer: Boolean(currentTx.hasUndecodedTransfer)
    };
  };
  return extractTransactionsInfo;
}
