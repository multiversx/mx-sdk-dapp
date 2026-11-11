import { getIsInIframe } from '../getIsInIframe';
import { isWindowAvailable } from '../isWindowAvailable';

jest.mock('../isWindowAvailable');

// jsdom does not allow replacing `window` or `window.top`, so the tests
// change `window.self` to make it differ from (or match) `window.top`
describe('getIsInIframe', () => {
  let selfSpy: jest.SpyInstance;

  const mockIsWindowAvailable = isWindowAvailable as jest.MockedFunction<
    typeof isWindowAvailable
  >;

  beforeEach(() => {
    selfSpy = jest.spyOn(window, 'self', 'get');
    jest.clearAllMocks();
    mockIsWindowAvailable.mockReturnValue(true);
  });

  afterEach(() => {
    selfSpy.mockRestore();
  });

  it('returns true when the window is framed', () => {
    selfSpy.mockImplementation(() => ({}) as Window & typeof globalThis);

    expect(getIsInIframe()).toBe(true);
  });

  it('returns true when the parent sends no referrer', () => {
    Object.defineProperty(document, 'referrer', {
      value: '',
      configurable: true
    });
    selfSpy.mockImplementation(() => ({}) as Window & typeof globalThis);

    expect(getIsInIframe()).toBe(true);
  });

  it('returns false when the window is not framed', () => {
    selfSpy.mockImplementation(() => window.top as Window & typeof globalThis);

    expect(getIsInIframe()).toBe(false);
  });

  it('returns false without a window', () => {
    mockIsWindowAvailable.mockReturnValue(false);

    expect(getIsInIframe()).toBe(false);
  });

  it('returns true when the frame windows cannot be read', () => {
    selfSpy.mockImplementation(() => {
      throw new Error('Security Error');
    });

    expect(getIsInIframe()).toBe(true);
  });
});
