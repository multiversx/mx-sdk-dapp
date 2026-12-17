import BigNumber from 'bignumber.js';
import { GAS_PRICE } from 'constants/mvx.constants';
import { EMPTY_PPU } from 'constants/placeholders.constants';
import { IPlainTransactionObject } from 'lib/sdkCore';
import { NetworkType } from 'types/network.types';
import { getRecommendedGasPrice } from './getRecommendedGasPrice';

// upper bound for the Fast and Faster options, relative to Standard (at least the network minimum)
const MAX_GAS_PRICE_MULTIPLIER = 30;

type GetGasPriceOptionsParamsType = {
  shard?: number;
  gasStationMetadata: NetworkType['gasStationMetadata'];
  transaction: IPlainTransactionObject;
  initialGasPrice?: number;
};

export const getGasPriceOptions = ({
  shard,
  gasStationMetadata,
  transaction,
  initialGasPrice = GAS_PRICE
}: GetGasPriceOptionsParamsType) => {
  const fastPpu = gasStationMetadata
    ? gasStationMetadata[Number(shard)]?.fast
    : EMPTY_PPU;

  const fasterPpu = gasStationMetadata
    ? gasStationMetadata[Number(shard)]?.faster
    : EMPTY_PPU;

  const standardGasPrice = getRecommendedGasPrice({
    transaction,
    gasPriceData: {
      initialGasPrice,
      ppu: EMPTY_PPU
    }
  });

  const fastGasPrice = getRecommendedGasPrice({
    transaction,
    gasPriceData: {
      initialGasPrice,
      ppu: fastPpu
    }
  });

  const fasterGasPrice = getRecommendedGasPrice({
    transaction,
    gasPriceData: {
      initialGasPrice,
      ppu: fasterPpu
    }
  });

  const gasPriceOptions = [
    {
      label: 'Standard',
      value: standardGasPrice
    }
  ];

  const standard = new BigNumber(standardGasPrice);
  const maxGasPrice = BigNumber.max(standard, GAS_PRICE).times(
    MAX_GAS_PRICE_MULTIPLIER
  );

  // a gas price is an integer; a fraction cannot be put in a transaction
  const getOption = (gasPrice: number, multiplier: number) => {
    const recommended = new BigNumber(gasPrice);
    const minimum = standard.times(multiplier);

    return BigNumber.min(
      recommended.isFinite() ? BigNumber.max(recommended, minimum) : minimum,
      maxGasPrice
    )
      .integerValue(BigNumber.ROUND_CEIL)
      .toNumber();
  };

  gasPriceOptions.push({
    label: 'Fast',
    value: getOption(fastGasPrice, 1.05)
  });

  gasPriceOptions.push({
    label: 'Faster',
    value: getOption(fasterGasPrice, 1.1)
  });

  return gasPriceOptions;
};
