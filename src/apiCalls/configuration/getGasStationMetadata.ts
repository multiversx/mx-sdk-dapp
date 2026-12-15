import axios from 'axios';
import { getCleanApiAddress } from 'apiCalls/configuration/getCleanApiAddress';
import { GAS_STATION_ENDPOINT } from 'apiCalls/endpoints';
import { gasStationSchema } from 'apiCalls/utils/apiResponseSchemas';
import { validateApiResponse } from 'apiCalls/utils/validateApiResponse';
import { NetworkType } from 'types/network.types';
import { getErrorLogDetails } from 'utils/network/getErrorLogDetails';

interface IGasStationApiResponse {
  lastBlock: number;
  fast: number;
  faster: number;
}

export async function getGasStationMetadataFromApi(
  shard: number,
  customApiAddress?: string
): Promise<NetworkType['gasStationMetadata'] | null> {
  const apiAddress = getCleanApiAddress(customApiAddress);
  const gasStationUrl = `${apiAddress}/${GAS_STATION_ENDPOINT}/${shard}`;

  try {
    const { data } = await axios.get<IGasStationApiResponse>(gasStationUrl);

    if (data) {
      validateApiResponse({
        data,
        schema: gasStationSchema,
        source: GAS_STATION_ENDPOINT
      });

      return {
        [shard]: {
          lastBlock: data.lastBlock,
          fast: data.fast,
          faster: data.faster
        }
      };
    }
    return null;
  } catch (err) {
    console.error(
      'Error fetching gas station metadata from:',
      gasStationUrl.split('?')[0],
      getErrorLogDetails(err)
    );
    return null;
  }
}
