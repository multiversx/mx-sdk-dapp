import axios from 'axios';
import { getGasStationMetadataFromApi } from 'apiCalls/configuration/getGasStationMetadata';
import { getEconomics } from 'apiCalls/economics/getEconomics';
import { getWebsocketUrl } from 'apiCalls/websocket/getWebsocketUrl';
import { getErrorLogDetails } from '../getErrorLogDetails';

const TOKEN = 'secret-native-auth-token';

const createRequestError = () =>
  Object.assign(new Error('Request failed with status code 500'), {
    config: {
      url: '/economics?apiKey=abc',
      baseURL: 'https://api.example/',
      headers: { Authorization: `Bearer ${TOKEN}`, 'x-custom': TOKEN }
    },
    request: { headers: { Authorization: `Bearer ${TOKEN}` } },
    response: {
      status: 500,
      config: { headers: { Authorization: `Bearer ${TOKEN}` } }
    }
  });

describe('getErrorLogDetails', () => {
  it('keeps the message, status and url without the query', () => {
    expect(getErrorLogDetails(createRequestError())).toBe(
      'Request failed with status code 500 (status 500) https://api.example/economics'
    );
  });

  it('keeps an absolute request url', () => {
    expect(
      getErrorLogDetails({
        message: 'Network Error',
        config: {
          url: 'https://other.example/path?x=1#y',
          baseURL: 'https://api.example'
        }
      })
    ).toBe('Network Error https://other.example/path');
  });

  it.each([
    ['a string', 'failed', 'failed'],
    ['an error without a request', new Error('failed'), 'failed'],
    ['an object without a message', {}, 'Unknown error'],
    ['undefined', undefined, 'undefined']
  ])('describes %s', (_case, error, expected) => {
    expect(getErrorLogDetails(error)).toBe(expected);
  });
});

describe('failed api requests', () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => null);
    jest.spyOn(axios, 'get').mockRejectedValue(createRequestError());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const getLogged = () => JSON.stringify(consoleError.mock.calls);

  it.each([
    ['economics', () => getEconomics({ baseURL: 'https://api.example' })],
    [
      'gas station',
      () => getGasStationMetadataFromApi(0, 'https://api.example')
    ],
    [
      'websocket config',
      () => getWebsocketUrl('https://api.example').catch(() => null)
    ]
  ])('logs a failed %s request without its headers', async (_name, call) => {
    await call();

    expect(consoleError).toHaveBeenCalled();
    expect(getLogged()).not.toContain(TOKEN);
    expect(getLogged()).not.toContain('apiKey');
  });
});
