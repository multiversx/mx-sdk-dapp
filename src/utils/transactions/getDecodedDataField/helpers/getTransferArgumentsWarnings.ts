import { getMultiEsdtTransferParseResult } from 'providers/strategies/helpers/signTransactions/helpers/getMultiEsdtTransferData/helpers/parseMultiEsdtTransferData';
import { ESDTTransferTypesEnum } from 'types/enums.types';
import { getTokenFromData } from 'utils/transactions/getInterpretedTransaction/helpers/getTokenFromData';

const SINGLE_TRANSFER_FUNCTIONS: string[] = [
  ESDTTransferTypesEnum.ESDTTransfer,
  ESDTTransferTypesEnum.ESDTNFTTransfer,
  ESDTTransferTypesEnum.ESDTNFTBurn
];

export const getTransferArgumentsWarnings = (parts: string[]): string[] => {
  const [functionName] = parts;
  const data = parts.join('@');

  const isUnreadable =
    functionName === ESDTTransferTypesEnum.MultiESDTNFTTransfer
      ? getMultiEsdtTransferParseResult(data).transactions.length === 0
      : SINGLE_TRANSFER_FUNCTIONS.includes(functionName) &&
        !getTokenFromData(data).tokenId;

  return isUnreadable
    ? [`Arguments of ${functionName} do not match the expected format`]
    : [];
};
