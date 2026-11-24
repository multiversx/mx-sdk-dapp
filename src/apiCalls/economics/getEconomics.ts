import axios from 'axios';
import { getCleanApiAddress } from 'apiCalls/configuration/getCleanApiAddress';
import { ECONOMICS_ENDPOINT } from 'apiCalls/endpoints';
import { economicsSchema } from 'apiCalls/utils/apiResponseSchemas';
import { validateApiResponse } from 'apiCalls/utils/validateApiResponse';
import { getErrorLogDetails } from 'utils/network/getErrorLogDetails';

export interface EconomicsInfoType {
  totalSupply: number;
  circulatingSupply: number;
  staked: number;
  price: number;
  marketCap: number;
  apr: number;
  topUpApr: number;
}

export async function getEconomics({
  url = ECONOMICS_ENDPOINT,
  baseURL
}: {
  url?: string;
  baseURL: string;
}) {
  const apiAddress = getCleanApiAddress(baseURL);
  const configUrl = `${apiAddress}/${url}`;
  try {
    const { data } = await axios.get<EconomicsInfoType>(configUrl);

    validateApiResponse({
      data,
      schema: economicsSchema,
      source: url
    });

    return data;
  } catch (err) {
    console.error('err fetching economics info', getErrorLogDetails(err));
    return null;
  }
}
