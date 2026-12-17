/**
 * @jest-environment-options {"url": "https://multiversx.com/technology?search=mock#main"}
 */
import { getWindowLocation } from '../getWindowLocation';
import { isWindowAvailable } from '../isWindowAvailable';

jest.mock('../isWindowAvailable');

const searchMock = '?search=mock';
const pathnameMock = '/technology';
const originMock = 'https://multiversx.com';
const hashMock = '#main';
const hrefMock = 'https://multiversx.com/technology?search=mock#main';

const mockIsWindowAvailable = isWindowAvailable as jest.MockedFunction<
  typeof isWindowAvailable
>;

// jsdom does not allow replacing `window.location`, so the page url is set
// through the environment options above
describe('Get window location', () => {
  beforeEach(() => {
    mockIsWindowAvailable.mockReturnValue(true);
  });

  it('Window should be undefined', () => {
    mockIsWindowAvailable.mockReturnValue(false);

    expect(getWindowLocation()).toStrictEqual({
      pathname: '',
      hash: '',
      origin: '',
      href: '',
      search: ''
    });
  });

  it('returns empty values when the window check throws', () => {
    mockIsWindowAvailable.mockImplementation(() => {
      throw new Error('window error');
    });

    expect(getWindowLocation().href).toStrictEqual('');
  });

  it('window should return search', () => {
    expect(getWindowLocation().search).toStrictEqual(searchMock);
  });

  it('Window should return pathname', () => {
    expect(getWindowLocation().pathname).toStrictEqual(pathnameMock);
  });

  it('Window should return origin', () => {
    expect(getWindowLocation().origin).toStrictEqual(originMock);
  });

  it('Window should return hash', () => {
    expect(getWindowLocation().hash).toStrictEqual(hashMock);
  });

  it('Window should return href', () => {
    expect(getWindowLocation().href).toStrictEqual(hrefMock);
  });
});
