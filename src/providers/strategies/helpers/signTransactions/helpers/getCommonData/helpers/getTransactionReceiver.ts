import { Address, Transaction } from 'lib/sdkCore';
import { TransactionTypesEnum } from 'types/enums.types';
import { getTokenFromData } from 'utils/transactions/getInterpretedTransaction/helpers/getTokenFromData';

const getMultiEsdtTransferReceiver = (data: string) => {
  const [, encodedReceiver] = data.split('@');

  try {
    return Address.newFromHex(encodedReceiver).toBech32();
  } catch {
    return null;
  }
};

export const getTransactionReceiver = (transaction: Transaction) => {
  const receiver = transaction.receiver.toBech32();
  const sender = transaction.sender.toBech32();

  if (receiver !== sender) {
    return receiver;
  }

  const data = Buffer.from(transaction.data).toString();

  if (data.startsWith(TransactionTypesEnum.MultiESDTNFTTransfer)) {
    return getMultiEsdtTransferReceiver(data) ?? receiver;
  }

  if (data.startsWith(TransactionTypesEnum.ESDTNFTTransfer)) {
    return getTokenFromData(data).receiver ?? receiver;
  }

  return receiver;
};
