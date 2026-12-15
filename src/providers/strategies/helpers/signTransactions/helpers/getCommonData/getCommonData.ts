import { BigNumber } from 'bignumber.js';
import { ACCOUNTS_ENDPOINT } from 'apiCalls/endpoints';
import {
  getPersistedTokenDetails,
  TokenOptionType
} from 'apiCalls/tokens/getPersistedTokenDetails';
import { MULTI_TRANSFER_EGLD_TOKEN } from 'constants/mvx.constants';
import { safeWindow } from 'constants/window.constants';
import { Transaction } from 'lib/sdkCore';
import { DECIMALS, DIGITS, formatAmount } from 'lib/sdkDappUtils';
import {
  FungibleTransactionType,
  ISignTransactionsPanelCommonData
} from 'managers/internal/SignTransactionsStateManager/types';
import { getExplorerAddress } from 'methods/network/getExplorerAddress';
import { getAccountProvider } from 'providers/helpers/accountProvider';
import { getTokenIdentifier } from 'providers/strategies/helpers/signTransactions/helpers/getCommonData/helpers/getTokenIdentifier';
import { NetworkType } from 'types/network.types';
import { NftEnumType } from 'types/tokens.types';
import {
  MultiSignTransactionType,
  TransactionDataTokenType
} from 'types/transactions.types';
import { decodeBase64 } from 'utils/decoders/base64Utils';
import { capitalize } from 'utils/operations/capitalize';
import { getUsdValue } from 'utils/operations/getUsdValue';
import { getExplorerLink } from 'utils/transactions/getExplorerLink';
import { getFeeData } from '../getFeeData';
import { getAllDecodedFormats } from './helpers/decodeDataField';
import { getEgldValue } from './helpers/getEgldValue';
import { getExtractTransactionsInfo } from './helpers/getExtractTransactionsInfo';
import { getGasPriceOptions } from './helpers/getGasPriceOptions';
import { getHighlight } from './helpers/getHighlight';
import { getHighlightOccurrence } from './helpers/getHighlightOccurrence';
import { getScCall } from './helpers/getScCall';
import { getTokenType } from './helpers/getTokenType';

export const TOKEN_TRANSFER_WARNINGS = {
  undecoded:
    'The token transfer in this transaction could not be read. Check the data before signing.',
  unresolved:
    'The token details could not be loaded, so the amount is shown without decimals. Check the data before signing.'
};

export type GetCommonDataPropsType = {
  allTransactions: MultiSignTransactionType[];
  currentScreenIndex: number;
  price?: number;
  network: NetworkType;
  signedIndexes: number[];
  egldLabel: string;
  address: string;
  signerAddress?: string;
  origin?: string;
  shard?: number;
  username?: string;
  parsedTransactionsByDataField: Record<string, TransactionDataTokenType>;
  gasPriceData: {
    initialGasPrice: number;
    gasPriceOption: number;
  };
};

export async function getCommonData({
  allTransactions,
  currentScreenIndex,
  egldLabel,
  network,
  gasPriceData,
  price,
  address,
  signerAddress,
  origin,
  username,
  shard,
  signedIndexes,
  parsedTransactionsByDataField
}: GetCommonDataPropsType) {
  const currentTransaction = allTransactions[currentScreenIndex];
  const sender = currentTransaction?.transaction?.sender.toString();
  const transaction = currentTransaction?.transaction;
  const plainTransaction = transaction?.toPlainObject();

  let tokenTransaction: {
    identifier?: string;
    amount: string;
    usdValue: string;
  } | null = null;

  let fungibleTransaction:
    | (FungibleTransactionType & {
        type: NftEnumType.NonFungibleESDT | NftEnumType.SemiFungibleESDT;
      })
    | null = null;

  const extractTransactionsInfo = getExtractTransactionsInfo({
    egldLabel,
    sender,
    apiAddress: network.apiAddress,
    address,
    signerAddress,
    parsedTransactionsByDataField
  });

  const txInfo = await extractTransactionsInfo(currentTransaction);

  const hasUndecodedTransfer = Boolean(txInfo?.hasUndecodedTransfer);
  const isEgld = !txInfo?.transactionTokenInfo?.tokenId;
  const { tokenId, nonce, amount = '' } = txInfo?.transactionTokenInfo ?? {};

  const isNftOrSft = tokenId && nonce && nonce.length > 0;
  const tokenIdForTokenDetails = isNftOrSft
    ? getTokenIdentifier({ tokenId, nonce })
    : tokenId;

  const isMultiTransferEgld =
    tokenIdForTokenDetails === MULTI_TRANSFER_EGLD_TOKEN;

  const tokenDetails: TokenOptionType = isMultiTransferEgld
    ? {
        tokenDecimals: Number(network.decimals),
        tokenLabel: egldLabel,
        tokenImageUrl: '',
        esdtPrice: price
      }
    : await getPersistedTokenDetails({
        tokenId: tokenIdForTokenDetails
      });

  const { esdtPrice, tokenDecimals, type, tokenImageUrl, error } = tokenDetails;

  const identifier = tokenIdForTokenDetails || undefined;

  const isTokenUnresolved = Boolean(!isEgld && error);

  const tokenTransferWarning = hasUndecodedTransfer
    ? TOKEN_TRANSFER_WARNINGS.undecoded
    : isTokenUnresolved
      ? TOKEN_TRANSFER_WARNINGS.unresolved
      : null;

  const isNft =
    type === NftEnumType.SemiFungibleESDT ||
    type === NftEnumType.NonFungibleESDT;

  if (hasUndecodedTransfer) {
    tokenTransaction = {
      identifier: undefined,
      amount: '',
      usdValue: ''
    };
  } else if (isTokenUnresolved) {
    // without the token details the decimals and the price are unknown
    tokenTransaction = {
      identifier,
      amount,
      usdValue: ''
    };
  } else if (isNft) {
    fungibleTransaction = {
      type,
      identifier,
      amount,
      imageURL: tokenImageUrl
    };
  } else {
    const getFormattedAmount = ({ addCommas }: { addCommas: boolean }) =>
      formatAmount({
        input: isEgld ? transaction.value.toString() : amount,
        decimals: isEgld ? Number(network.decimals) : tokenDecimals,
        digits: Number(network.digits),
        addCommas
      });

    const formattedAmount = getFormattedAmount({ addCommas: true });
    const rawAmount = getFormattedAmount({ addCommas: false });
    const tokenPrice = Number(isEgld ? price : esdtPrice);
    const usdValue = getUsdValue({
      amount: rawAmount,
      usd: tokenPrice,
      addEqualSign: true
    });

    const esdtIdentifier =
      identifier === MULTI_TRANSFER_EGLD_TOKEN ? egldLabel : identifier;
    tokenTransaction = {
      identifier: esdtIdentifier ?? egldLabel,
      amount: formattedAmount,
      usdValue
    };
  }

  const egldValue = getEgldValue({
    isEgld: isEgld && !hasUndecodedTransfer,
    value: transaction.value.toString(),
    decimals: Number(network.decimals),
    digits: Number(network.digits),
    price
  });

  const { feeLimitFormatted, feeInFiatLimit } = getFeeData({
    transaction: Transaction.newFromPlainObject({
      ...plainTransaction,
      gasPrice: gasPriceData.gasPriceOption
    }),
    price
  });

  const gasPriceOptions = getGasPriceOptions({
    shard,
    initialGasPrice: gasPriceData.initialGasPrice,
    transaction: plainTransaction,
    gasStationMetadata: network.gasStationMetadata
  });

  const { gasPriceOption } = gasPriceData;
  const provider = getAccountProvider();
  const providerType = provider.getType();
  const providerName = capitalize(providerType as string);
  const transactionsCount = allTransactions.length;

  const currentIndexToSign =
    signedIndexes.length > 0 ? signedIndexes[signedIndexes.length - 1] + 1 : 0;

  const data = decodeBase64(plainTransaction?.data ?? '');
  const highlight = getHighlight(txInfo?.transactionTokenInfo);
  const highlightOccurrence = getHighlightOccurrence({
    data,
    highlight,
    transferIndex: currentTransaction?.transactionIndex ?? 0
  });
  const decodedData = getAllDecodedFormats({ data, identifier, highlight });
  const explorerAddress = getExplorerAddress();
  const explorerLink = getExplorerLink({
    to: `/${ACCOUNTS_ENDPOINT}/${address}`,
    explorerAddress
  });

  const needsSigning =
    transactionsCount === 1 ||
    (txInfo?.needsSigning && !signedIndexes.includes(currentScreenIndex));

  const formattedGasPrice = formatAmount({
    input: gasPriceOption.toString(),
    decimals: DECIMALS,
    addCommas: true,
    digits: DIGITS
  });

  const formattedGasLimit = new BigNumber(plainTransaction.gasLimit).toFormat({
    decimalSeparator: '.',
    groupSeparator: ',',
    groupSize: 3
  });

  const commonData: ISignTransactionsPanelCommonData = {
    receiver: txInfo?.receiver ?? plainTransaction.receiver.toString(),
    data,
    decodedData,
    gasPrice: formattedGasPrice,
    gasLimit: formattedGasLimit,
    explorerLink,
    gasPriceOption,
    gasPriceOptions,
    egldLabel,
    tokenType: getTokenType(type),
    feeLimit: feeLimitFormatted,
    feeInFiatLimit,
    transactionsCount,
    currentIndex: currentScreenIndex,
    currentIndexToSign,
    highlight,
    ...(highlightOccurrence > 0 ? { highlightOccurrence } : {}),
    scCall: getScCall(txInfo?.transactionTokenInfo),
    needsSigning,
    isEditable: txInfo?.needsSigning,
    providerName,
    address,
    sender,
    ...(txInfo?.relayer ? { relayer: txInfo.relayer } : {}),
    username,
    origin: origin ?? safeWindow.location?.origin,
    ...(txInfo?.receiverScamInfo
      ? { receiverScamInfo: txInfo.receiverScamInfo }
      : {}),
    ...(egldValue ? { egldValue } : {}),
    ...(tokenTransferWarning ? { tokenTransferWarning } : {})
  };

  return { commonData, tokenTransaction, fungibleTransaction };
}
