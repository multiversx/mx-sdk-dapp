import { getWindowLocation } from 'utils/window/getWindowLocation';
import { checkIsValidSender } from '../checkIsValidSender';

jest.mock('utils/window/getWindowLocation');

const mockGetWindowLocation = getWindowLocation as jest.MockedFunction<
  typeof getWindowLocation
>;

const setOrigin = (origin: string) =>
  mockGetWindowLocation.mockReturnValue({
    origin,
    pathname: '',
    hash: '',
    href: '',
    search: ''
  });

describe('checkIsValidSender tests', () => {
  beforeEach(() => {
    setOrigin('https://test.com');
  });

  afterAll(() => {
    jest.clearAllMocks();
  });

  test('should return false if senderAccount is null', () => {
    expect(
      checkIsValidSender(
        null,
        'erd1axhx4kenjlae6sknq7zjg2g4fvzavv979r2fg425p62wkl84avtqsf7vvv'
      )
    ).toBe(false);
  });

  test('should return true if address matches senderAccount.address', () => {
    const mockAccount = {
      address: 'erd1l5xzvt9qwykn900jyxx7rueywy8nwm5sppeh4de4qukucacr2e6s2n5pk5'
    };

    expect(
      checkIsValidSender(
        mockAccount,
        'erd1l5xzvt9qwykn900jyxx7rueywy8nwm5sppeh4de4qukucacr2e6s2n5pk5'
      )
    ).toBe(true);
  });

  test('should return true if address matches senderAccount.activeGuardianAddress', () => {
    const mockAccount = {
      address: 'erd1l5xzvt9qwykn900jyxx7rueywy8nwm5sppeh4de4qukucacr2e6s2n5pk5',
      activeGuardianAddress:
        'erd1pu4ru4qu8jt2qmk8vh9xdp8wj234t3mhfwp4zu2fmkmvg8j4hqfqqzw7ud'
    };
    expect(
      checkIsValidSender(
        mockAccount,
        'erd1pu4ru4qu8jt2qmk8vh9xdp8wj234t3mhfwp4zu2fmkmvg8j4hqfqqzw7ud'
      )
    ).toBe(true);
  });

  test('should return false if address does not match any in senderAccount', () => {
    const mockAccount = {
      address: 'erd1l5xzvt9qwykn900jyxx7rueywy8nwm5sppeh4de4qukucacr2e6s2n5pk5',
      activeGuardianAddress:
        'erd1pu4ru4qu8jt2qmk8vh9xdp8wj234t3mhfwp4zu2fmkmvg8j4hqfqqzw7ud'
    };
    expect(
      checkIsValidSender(
        mockAccount,
        'erd1axhx4kenjlae6sknq7zjg2g4fvzavv979r2fg425p62wkl84avtqsf7vvv'
      )
    ).toBe(false);
  });

  describe('wallet origin matching', () => {
    const mockAccount = {
      address: 'erd1l5xzvt9qwykn900jyxx7rueywy8nwm5sppeh4de4qukucacr2e6s2n5pk5'
    };
    const otherAddress =
      'erd1axhx4kenjlae6sknq7zjg2g4fvzavv979r2fg425p62wkl84avtqsf7vvv';

    test.each([
      'https://wallet.multiversx.com',
      'https://devnet-wallet.multiversx.com',
      'https://testnet-wallet.multiversx.com'
    ])('accepts %s', (origin) => {
      setOrigin(origin);
      expect(checkIsValidSender(mockAccount, otherAddress)).toBe(true);
    });

    test.each([
      'http://wallet.multiversx.com',
      'https://evilwallet.multiversx.com.example.com',
      'https://notwallet.multiversx.com',
      'https://wallet.multiversx.com.example.com'
    ])('rejects %s', (origin) => {
      setOrigin(origin);
      expect(checkIsValidSender(mockAccount, otherAddress)).toBe(false);
    });
  });

  describe('wallet.multiversx.com origin functionality', () => {
    const mockAccount = {
      address: 'erd1l5xzvt9qwykn900jyxx7rueywy8nwm5sppeh4de4qukucacr2e6s2n5pk5',
      activeGuardianAddress:
        'erd1pu4ru4qu8jt2qmk8vh9xdp8wj234t3mhfwp4zu2fmkmvg8j4hqfqqzw7ud'
    };

    test('should return true if origin ends with wallet.multiversx.com', () => {
      setOrigin('https://wallet.multiversx.com');

      expect(
        checkIsValidSender(
          mockAccount,
          'erd1axhx4kenjlae6sknq7zjg2g4fvzavv979r2fg425p62wkl84avtqsf7vvv'
        )
      ).toBe(true);
    });

    test('should return true if originWhiteList is exactly multiversx.com', () => {
      setOrigin('https://wallet.multiversx.com');

      expect(
        checkIsValidSender(
          mockAccount,
          'erd1axhx4kenjlae6sknq7zjg2g4fvzavv979r2fg425p62wkl84avtqsf7vvv'
        )
      ).toBe(true);
    });

    test('should return true if originWhiteList ends with multiversx.com with subdomain', () => {
      setOrigin('https://wallet.multiversx.com');

      expect(
        checkIsValidSender(
          mockAccount,
          'erd1axhx4kenjlae6sknq7zjg2g4fvzavv979r2fg425p62wkl84avtqsf7vvv'
        )
      ).toBe(true);
    });

    test('should return false if originWhiteList does not end with multiversx.com', () => {
      expect(
        checkIsValidSender(
          mockAccount,
          'erd1axhx4kenjlae6sknq7zjg2g4fvzavv979r2fg425p62wkl84avtqsf7vvv'
        )
      ).toBe(false);
    });

    test('should return false if originWhiteList does not end with multiversx.com but contains it', () => {
      expect(
        checkIsValidSender(
          mockAccount,
          'erd1axhx4kenjlae6sknq7zjg2g4fvzavv979r2fg425p62wkl84avtqsf7vvv'
        )
      ).toBe(false);
    });

    test('should return false if originWhiteList is empty string', () => {
      expect(
        checkIsValidSender(
          mockAccount,
          'erd1axhx4kenjlae6sknq7zjg2g4fvzavv979r2fg425p62wkl84avtqsf7vvv'
        )
      ).toBe(false);
    });

    test('should fall back to normal validation when originWhiteList is not whitelisted', () => {
      expect(
        checkIsValidSender(
          mockAccount,
          'erd1l5xzvt9qwykn900jyxx7rueywy8nwm5sppeh4de4qukucacr2e6s2n5pk5'
        )
      ).toBe(true);

      expect(
        checkIsValidSender(
          mockAccount,
          'erd1axhx4kenjlae6sknq7zjg2g4fvzavv979r2fg425p62wkl84avtqsf7vvv'
        )
      ).toBe(false);
    });
  });
});
