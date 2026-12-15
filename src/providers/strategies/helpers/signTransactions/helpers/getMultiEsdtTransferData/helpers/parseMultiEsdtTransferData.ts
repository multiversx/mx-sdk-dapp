import { TransactionTypesEnum } from 'types/enums.types';
import { MultiEsdtTransactionType } from 'types/transactions.types';
import {
  decodeHexArgument,
  decodeTokenArgument,
  toEvenHex
} from 'utils/decoders/decodeHexArgument';

const ARGUMENTS_PER_TRANSFER = 3;

const parseTransfers = ({
  receiver,
  encodedTxCount,
  rest
}: {
  receiver: string;
  encodedTxCount: string;
  rest: string[];
}): MultiEsdtTransactionType[] => {
  const txCount = decodeHexArgument(encodedTxCount);

  if (
    txCount == null ||
    txCount <= BigInt(0) ||
    txCount * BigInt(ARGUMENTS_PER_TRANSFER) > BigInt(rest.length)
  ) {
    return [];
  }

  const transferCount = Number(txCount);
  const transactions: MultiEsdtTransactionType[] = [];

  for (let txIndex = 0; txIndex < transferCount; txIndex++) {
    const start = txIndex * ARGUMENTS_PER_TRANSFER;
    const [encodedToken, encodedNonce, encodedAmount] = rest.slice(
      start,
      start + ARGUMENTS_PER_TRANSFER
    );

    const token = decodeTokenArgument(encodedToken);
    const nonce = decodeHexArgument(encodedNonce);
    const amount = decodeHexArgument(encodedAmount);

    if (token == null || nonce == null || amount == null) {
      return [];
    }

    const isNft = nonce > BigInt(0);

    transactions.push({
      type: isNft
        ? TransactionTypesEnum.nftTransaction
        : TransactionTypesEnum.esdtTransaction,
      data: `${encodedToken}@${encodedNonce}@${encodedAmount}`,
      receiver,
      token,
      ...(isNft ? { nonce: toEvenHex(nonce) } : {}),
      amount: amount.toString()
    });
  }

  const contractCallDataIndex = transferCount * ARGUMENTS_PER_TRANSFER;

  if (rest[contractCallDataIndex]) {
    transactions.push({
      type: TransactionTypesEnum.scCall,
      data: rest.slice(contractCallDataIndex).join('@'),
      receiver
    });
  }

  return transactions;
};

export function getMultiEsdtTransferParseResult(data?: string): {
  isMultiTransfer: boolean;
  transactions: MultiEsdtTransactionType[];
} {
  const isMultiTransfer =
    typeof data === 'string' &&
    data.split('@')[0] === TransactionTypesEnum.MultiESDTNFTTransfer;

  if (!isMultiTransfer) {
    return { isMultiTransfer, transactions: [] };
  }

  const [, receiver, encodedTxCount = '', ...rest] = data.split('@');

  if (!receiver) {
    return { isMultiTransfer, transactions: [] };
  }

  try {
    return {
      isMultiTransfer,
      transactions: parseTransfers({ receiver, encodedTxCount, rest })
    };
  } catch (err) {
    console.error('failed parsing tx', err);
    return { isMultiTransfer, transactions: [] };
  }
}

export function parseMultiEsdtTransferData(data?: string) {
  return getMultiEsdtTransferParseResult(data).transactions;
}
