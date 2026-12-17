import { ESDTTransferTypesEnum } from 'types/enums.types';
import { DecodeMethodEnum } from 'types/serverTransactions.types';
import { decodeHexArgument } from 'utils/decoders/decodeHexArgument';
import { decodeByMethod } from './decodeByMethod';

interface ISmartDecodedParts {
  parts: string[];
  decodedParts: string[];
  identifier?: string;
}

const HEX_REGEX = /^[0-9a-f]+$/i;

const getNumericIndexes = (parts: string[]): number[] => {
  switch (parts[0]) {
    case ESDTTransferTypesEnum.ESDTTransfer:
    case ESDTTransferTypesEnum.ESDTLocalMint:
    case ESDTTransferTypesEnum.ESDTLocalBurn:
      return [2];
    case ESDTTransferTypesEnum.ESDTNFTTransfer:
    case ESDTTransferTypesEnum.ESDTNFTBurn:
    case ESDTTransferTypesEnum.ESDTNFTAddQuantity:
      return [2, 3];
    case ESDTTransferTypesEnum.MultiESDTNFTTransfer: {
      const indexes = [2];
      const count = decodeHexArgument(parts[2] ?? '');
      const transferArguments = parts.length - 3;

      // a count that does not match the arguments shows every nonce and amount position as a number
      const transferCount =
        count != null && count * BigInt(3) <= BigInt(transferArguments)
          ? Number(count)
          : Math.ceil(transferArguments / 3);

      for (let i = 0; i < transferCount && 4 + 3 * i < parts.length; i++) {
        indexes.push(4 + 3 * i, 5 + 3 * i);
      }

      return indexes;
    }
    default:
      return [];
  }
};

export const getSmartDecodedParts = ({
  parts,
  decodedParts,
  identifier
}: ISmartDecodedParts) => {
  const smartDecodedParts = [...decodedParts];

  getNumericIndexes(parts).forEach((index) => {
    if (parts[index] && HEX_REGEX.test(parts[index])) {
      smartDecodedParts[index] = decodeByMethod({
        data: parts[index],
        decodeMethod: DecodeMethodEnum.decimal
      });
    }
  });

  if (identifier === ESDTTransferTypesEnum.ESDTNFTTransfer && parts[1]) {
    const base64Buffer = Buffer.from(String(parts[1]), 'base64');
    smartDecodedParts[1] = decodeByMethod({
      data: base64Buffer.toString('hex'),
      decodeMethod: DecodeMethodEnum.decimal
    });
  }

  return smartDecodedParts;
};
