import { getIsInIframe } from '../getIsInIframe';
import { isWindowAvailable } from '../isWindowAvailable';

jest.mock('../isWindowAvailable');

describe('getIsInIframe', () => {
  let windowSpy: jest.SpyInstance;

  const mockIsWindowAvailable = isWindowAvailable as jest.MockedFunction<
    typeof isWindowAvailable
  >;

  beforeEach(() => {
    windowSpy = jest.spyOn(window, 'window', 'get');
    jest.clearAllMocks();
    mockIsWindowAvailable.mockReturnValue(true);
  });

  afterEach(() => {
    windowSpy.mockRestore();
  });

  it('returns true when the window is framed', () => {
    windowSpy.mockImplementation(() => ({
      self: {},
      top: { different: true }
    }));

    expect(getIsInIframe()).toBe(true);
  });

  it('returns true when the parent sends no referrer', () => {
    Object.defineProperty(document, 'referrer', {
      value: '',
      configurable: true
    });
    windowSpy.mockImplementation(() => ({
      self: {},
      top: { different: true },
      document
    }));

    expect(getIsInIframe()).toBe(true);
  });

  it('returns false when the window is not framed', () => {
    const mockWindow = { self: {}, top: {} };
    mockWindow.self = mockWindow;
    mockWindow.top = mockWindow;
    windowSpy.mockImplementation(() => mockWindow);

    expect(getIsInIframe()).toBe(false);
  });

  it('returns false without a window', () => {
    mockIsWindowAvailable.mockReturnValue(false);

    expect(getIsInIframe()).toBe(false);
  });

  it('returns true when the top window cannot be read', () => {
    windowSpy.mockImplementation(() => ({
      self: {},
      get top() {
        throw new Error('Security Error');
      }
    }));

    expect(getIsInIframe()).toBe(true);
  });
});
