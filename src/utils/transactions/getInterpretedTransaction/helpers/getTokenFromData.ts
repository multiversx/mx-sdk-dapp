import { Address } from 'lib/sdkCore';
import { TransactionTypesEnum } from 'types/enums.types';
import {
  decodeHexArgument,
  decodeTokenArgument,
  toEvenHex
} from 'utils/decoders/decodeHexArgument';
import { decodePart } from 'utils/decoders/decodePart';

const noData = {
  tokenId: '',
  amount: ''
};

const PUBLIC_KEY_HEX = /^[0-9a-f]{64}$/i;

export const decodeData = (data: string) => {
  const nonceIndex = 2;
  const amountIndex = 3;
  const parts = data.split('@');
  const decodedParts = parts.map((part, i) =>
    [nonceIndex, amountIndex].includes(i) ? part : decodePart(part)
  );
  return decodedParts;
};

const getNftArguments = ({
  encodedCollection,
  encodedNonce,
  encodedQuantity
}: {
  encodedCollection: string;
  encodedNonce: string;
  encodedQuantity: string;
}) => {
  if (!encodedNonce || !encodedQuantity) {
    return null;
  }

  const collection = decodeTokenArgument(encodedCollection);
  const nonce = decodeHexArgument(encodedNonce);
  const quantity = decodeHexArgument(encodedQuantity);

  if (collection == null || nonce == null || quantity == null) {
    return null;
  }

  if (nonce <= BigInt(0)) {
    return null;
  }

  const evenNonce = toEvenHex(nonce);

  return {
    tokenId: `${collection}-${evenNonce}`,
    amount: quantity.toString(),
    collection,
    nonce: evenNonce
  };
};

export function getTokenFromData(data?: string): {
  tokenId: string;
  amount: string;
  collection?: string;
  nonce?: string;
  receiver?: string;
} {
  if (!data) {
    return noData;
  }

  const [functionName, ...args] = data.split('@');
  const hasArguments = data.includes('@');

  const isTokenTransfer = functionName === TransactionTypesEnum.ESDTTransfer;
  const isNftTransfer =
    functionName === TransactionTypesEnum.ESDTNFTTransfer && hasArguments;
  const isNftBurn =
    functionName === TransactionTypesEnum.ESDTNFTBurn && hasArguments;

  try {
    if (isTokenTransfer) {
      const [encodedToken = '', encodedAmount = ''] = args;
      const tokenId = decodeTokenArgument(encodedToken);
      const amount = encodedAmount ? decodeHexArgument(encodedAmount) : null;

      if (tokenId == null || amount == null) {
        return noData;
      }

      return {
        tokenId,
        amount: amount.toString()
      };
    }

    if (isNftTransfer) {
      const [
        encodedCollection = '',
        encodedNonce = '',
        encodedQuantity = '',
        encodedReceiver = ''
      ] = args;

      const nft = getNftArguments({
        encodedCollection,
        encodedNonce,
        encodedQuantity
      });

      if (!nft || !PUBLIC_KEY_HEX.test(encodedReceiver)) {
        return noData;
      }

      return {
        ...nft,
        receiver: Address.newFromHex(encodedReceiver).toBech32()
      };
    }

    if (isNftBurn) {
      const [encodedCollection = '', encodedNonce = '', encodedQuantity = ''] =
        args;

      return (
        getNftArguments({ encodedCollection, encodedNonce, encodedQuantity }) ??
        noData
      );
    }
  } catch {
    return noData;
  }

  return noData;
}
