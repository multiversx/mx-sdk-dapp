import { TransactionTypesEnum } from 'types/enums.types';

// MultiESDTNFTTransfer@receiver@count@token@nonce@amount@...
const TRANSFERS_START = 3;
const TRANSFER_PARTS = 3;

// which occurrence of the highlight is this transfer's, when transfers repeat the same data
export const getHighlightOccurrence = ({
  data,
  highlight,
  transferIndex
}: {
  data: string;
  highlight?: string | null;
  transferIndex: number;
}) => {
  const parts = data.split('@');

  if (
    !highlight ||
    parts[0] !== TransactionTypesEnum.MultiESDTNFTTransfer ||
    transferIndex < 0
  ) {
    return 0;
  }

  const transferStart = TRANSFERS_START + transferIndex * TRANSFER_PARTS;
  const offset = parts.slice(0, transferStart).join('@').length + 1;

  let occurrence = 0;
  let index = data.indexOf(highlight);

  while (index !== -1 && index < offset) {
    occurrence++;
    index = data.indexOf(highlight, index + 1);
  }

  return index === offset ? occurrence : 0;
};
