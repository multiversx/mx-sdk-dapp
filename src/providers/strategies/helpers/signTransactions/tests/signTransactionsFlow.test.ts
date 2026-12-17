import { EventBus } from '@multiversx/sdk-dapp-ui/utils/EventBus';
import { account, testNetwork } from '__mocks__';
import { getEconomics } from 'apiCalls/economics/getEconomics';
import { Address, Transaction } from 'lib/sdkCore';
import { SignTransactionsStateManager } from 'managers/internal/SignTransactionsStateManager';
import { SignEventsEnum } from 'managers/internal/SignTransactionsStateManager/types';
import { ProviderTypeEnum } from 'providers/types/providerFactory.types';
import { providerSettingsSelector } from 'store/selectors/configSelectors';
import { ComponentFactory } from 'utils/ComponentFactory';
import { getCommonData } from '../helpers/getCommonData/getCommonData';
import { signTransactions } from '../signTransactions';

jest.mock('methods/network/getEgldLabel', () => ({
  getEgldLabel: () => testNetwork.egldLabel
}));

jest.mock('methods/account/getAccount', () => ({
  getAccount: () => account
}));

jest.mock('store/selectors/networkSelectors', () => ({
  networkSelector: () => testNetwork
}));

jest.mock('store/selectors/configSelectors', () => ({
  providerSettingsSelector: jest.fn()
}));

jest.mock('apiCalls/economics/getEconomics', () => ({
  getEconomics: jest.fn().mockResolvedValue({ price: 30 })
}));

jest.mock('../helpers/getCommonData/getCommonData', () => ({
  getCommonData: jest.fn()
}));

jest.mock('providers/helpers/accountProvider', () => ({
  getAccountProvider: () => ({ getType: () => ProviderTypeEnum.extension })
}));

jest.spyOn(ComponentFactory, 'create').mockResolvedValue({
  getEventBus: async () => new EventBus()
});

const self = Address.newFromBech32(account.address);
const destination = Address.newFromHex('22'.repeat(32));

const createMultiTransfer = () =>
  new Transaction({
    nonce: 10n,
    value: 0n,
    sender: self,
    receiver: self,
    gasLimit: 2_000_000n,
    gasPrice: 1_000_000_000n,
    chainID: 'D',
    data: new Uint8Array(
      Buffer.from(
        `MultiESDTNFTTransfer@${destination.toHex()}@02@544f4b454e2d313233343536@@01@544f4b454e2d616263646566@@02`
      )
    )
  });

const handleSign = jest.fn(async (transactions: Transaction[]) => transactions);
const guardTransactions = jest.fn(async (transactions: Transaction[]) => [
  ...transactions
]);

describe('signTransactions flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns no transactions for an empty input without opening the panel', async () => {
    const openUI = jest.spyOn(
      SignTransactionsStateManager.getInstance(),
      'openUI'
    );

    await expect(
      signTransactions({ transactions: [], handleSign })
    ).resolves.toEqual([]);

    expect(openUI).not.toHaveBeenCalled();
    expect(handleSign).not.toHaveBeenCalled();
  });

  describe('with skipSigningUi for one call', () => {
    beforeEach(() => {
      // the panel stays enabled globally
      (providerSettingsSelector as jest.Mock).mockReturnValue(null);
    });

    it('signs without opening the panel', async () => {
      const openUI = jest.spyOn(
        SignTransactionsStateManager.getInstance(),
        'openUI'
      );
      const transaction = createMultiTransfer();

      const signed = await signTransactions({
        transactions: [transaction],
        handleSign,
        guardTransactions,
        options: { skipSigningUi: true }
      });

      expect(openUI).not.toHaveBeenCalled();
      expect(handleSign).toHaveBeenCalledTimes(1);
      expect(signed).toEqual([transaction]);
    });
  });

  describe('with the signing panel disabled', () => {
    beforeEach(() => {
      (providerSettingsSelector as jest.Mock).mockReturnValue({
        isSigningUiEnabled: false
      });
    });

    it('signs a multi-transfer once', async () => {
      const transaction = createMultiTransfer();

      const signed = await signTransactions({
        transactions: [transaction],
        handleSign,
        guardTransactions
      });

      expect(handleSign).toHaveBeenCalledTimes(1);
      expect(signed).toEqual([transaction]);
    });

    it('runs the callback before guarding', async () => {
      const replacement = createMultiTransfer();
      const callback = jest.fn().mockResolvedValue([replacement]);

      const signed = await signTransactions({
        transactions: [createMultiTransfer()],
        handleSign,
        guardTransactions,
        options: { callback }
      });

      expect(callback).toHaveBeenCalledTimes(1);
      expect(guardTransactions).toHaveBeenCalledWith([replacement]);
      expect(signed).toEqual([replacement]);
    });

    it('skips guarding when asked to', async () => {
      await signTransactions({
        transactions: [createMultiTransfer()],
        handleSign,
        guardTransactions,
        options: { skipGuardian: true }
      });

      expect(guardTransactions).not.toHaveBeenCalled();
    });
  });

  describe('with the signing panel enabled', () => {
    beforeEach(() => {
      (providerSettingsSelector as jest.Mock).mockReturnValue(null);
    });

    it('rejects when the panel is closed before the first screen is ready', async () => {
      const manager = SignTransactionsStateManager.getInstance();
      let releaseEconomics: () => void = () => {};
      (getEconomics as jest.Mock).mockImplementationOnce(
        () => new Promise((resolve) => (releaseEconomics = () => resolve({})))
      );
      (getCommonData as jest.Mock).mockResolvedValue({
        commonData: { needsSigning: true }
      });

      const signPromise = signTransactions({
        transactions: [createMultiTransfer()],
        handleSign,
        guardTransactions
      });

      await new Promise(process.nextTick);
      manager
        .getEventHandlers(SignEventsEnum.CLOSE)
        .forEach((handler) => handler());

      await expect(signPromise).rejects.toThrow(
        'Transaction signing cancelled by user'
      );

      releaseEconomics();
    });

    it('rejects and closes the panel when the first screen cannot be loaded', async () => {
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const manager = SignTransactionsStateManager.getInstance();
      const closeUI = jest.spyOn(manager, 'closeUI');
      (getCommonData as jest.Mock).mockRejectedValue(new Error('API down'));

      await expect(
        signTransactions({
          transactions: [createMultiTransfer()],
          handleSign,
          guardTransactions
        })
      ).rejects.toThrow('API down');

      expect(closeUI).toHaveBeenCalled();
      expect(handleSign).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    it('stops when the panel is closed while the provider signs', async () => {
      const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
      const manager = SignTransactionsStateManager.getInstance();
      const callback = jest.fn(async (transactions: Transaction[]) => [
        ...transactions
      ]);
      let releaseSigning: () => void = () => {};
      const pendingSign = jest.fn(
        (transactions: Transaction[]) =>
          new Promise<Transaction[]>(
            (resolve) => (releaseSigning = () => resolve(transactions))
          )
      );
      (getCommonData as jest.Mock).mockResolvedValue({
        commonData: { needsSigning: true }
      });

      const signPromise = signTransactions({
        transactions: [
          new Transaction({
            nonce: 10n,
            value: 1n,
            sender: self,
            receiver: destination,
            gasLimit: 50_000n,
            gasPrice: 1_000_000_000n,
            chainID: 'D'
          })
        ],
        handleSign: pendingSign,
        guardTransactions,
        options: { callback }
      });

      await flush();
      manager
        .getEventHandlers(SignEventsEnum.CONFIRM)
        .forEach((handler) => handler());
      await flush();

      expect(pendingSign).toHaveBeenCalledTimes(1);

      manager
        .getEventHandlers(SignEventsEnum.CLOSE)
        .forEach((handler) => handler());

      await expect(signPromise).rejects.toThrow(
        'Transaction signing cancelled by user'
      );

      const commonDataCalls = (getCommonData as jest.Mock).mock.calls.length;
      releaseSigning();
      await flush();

      expect(callback).not.toHaveBeenCalled();
      expect(guardTransactions).not.toHaveBeenCalled();
      expect(getCommonData).toHaveBeenCalledTimes(commonDataCalls);
    });

    it('ignores the panel while the provider signs', async () => {
      const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
      const manager = SignTransactionsStateManager.getInstance();
      const send = (event: SignEventsEnum) =>
        manager.getEventHandlers(event).forEach((handler) => handler());

      const releases: Array<() => void> = [];
      const pendingSign = jest.fn(
        (transactions: Transaction[]) =>
          new Promise<Transaction[]>((resolve) =>
            releases.push(() => resolve(transactions))
          )
      );
      (getCommonData as jest.Mock).mockResolvedValue({
        commonData: { needsSigning: true, transactionsCount: 2 }
      });

      const createTransfer = (nonce: bigint) =>
        new Transaction({
          nonce,
          value: 1n,
          sender: self,
          receiver: destination,
          gasLimit: 50_000n,
          gasPrice: 1_000_000_000n,
          chainID: 'D'
        });

      const signPromise = signTransactions({
        transactions: [createTransfer(10n), createTransfer(11n)],
        handleSign: pendingSign,
        guardTransactions
      });

      await flush();
      send(SignEventsEnum.CONFIRM);
      await flush();
      send(SignEventsEnum.CONFIRM);
      send(SignEventsEnum.NEXT);
      await flush();

      expect(pendingSign).toHaveBeenCalledTimes(1);

      releases[0]();
      await flush();
      send(SignEventsEnum.CONFIRM);
      await flush();
      releases[1]();

      const signed = await signPromise;

      expect(pendingSign).toHaveBeenCalledTimes(2);
      expect(signed.map((transaction) => transaction.nonce)).toEqual([
        10n,
        11n
      ]);
    });
  });

  describe('with overlapping signings', () => {
    const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

    const createTransfer = (nonce: bigint) =>
      new Transaction({
        nonce,
        value: 1n,
        sender: self,
        receiver: destination,
        gasLimit: 50_000n,
        gasPrice: 1_000_000_000n,
        chainID: 'D'
      });

    const getScreenNonce = ({
      allTransactions,
      currentScreenIndex
    }: Parameters<typeof getCommonData>[0]) =>
      Number(allTransactions[currentScreenIndex].transaction.nonce);

    beforeEach(() => {
      (providerSettingsSelector as jest.Mock).mockReturnValue(null);
    });

    it('signs the transaction on screen and settles every signing', async () => {
      const manager = SignTransactionsStateManager.getInstance();
      const shownNonces: number[] = [];
      const setScreenCommonData = jest
        .spyOn(manager, 'setScreenCommonData')
        .mockImplementation((commonData) => {
          shownNonces.push(Number(commonData.data));
        });

      // the first signing loads its screen slower than the second one
      (getCommonData as jest.Mock).mockImplementation(async (props) => {
        const nonce = getScreenNonce(props);
        await new Promise((resolve) =>
          setTimeout(resolve, nonce === 10 ? 5 : 0)
        );

        return {
          commonData: {
            needsSigning: true,
            transactionsCount: 1,
            data: String(nonce)
          }
        };
      });

      const confirm = () =>
        manager
          .getEventHandlers(SignEventsEnum.CONFIRM)
          .forEach((handler) => handler());

      const first = signTransactions({
        transactions: [createTransfer(10n)],
        handleSign,
        guardTransactions
      });
      const second = signTransactions({
        transactions: [createTransfer(20n)],
        handleSign,
        guardTransactions
      });

      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(shownNonces).toEqual([10]);

      confirm();
      const [firstSigned] = await first;

      expect(firstSigned.nonce).toBe(10n);

      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(shownNonces).toEqual([10, 20]);

      confirm();
      const [secondSigned] = await second;

      expect(secondSigned.nonce).toBe(20n);
      expect(
        handleSign.mock.calls.map(([[transaction]]) => transaction.nonce)
      ).toEqual([10n, 20n]);

      setScreenCommonData.mockRestore();
    });

    it('starts the next signing after the previous one is cancelled', async () => {
      const manager = SignTransactionsStateManager.getInstance();
      (getCommonData as jest.Mock).mockResolvedValue({
        commonData: { needsSigning: true, transactionsCount: 1 }
      });

      const first = signTransactions({
        transactions: [createTransfer(10n)],
        handleSign,
        guardTransactions
      });
      const second = signTransactions({
        transactions: [createTransfer(20n)],
        handleSign,
        guardTransactions
      });

      await flush();
      manager
        .getEventHandlers(SignEventsEnum.CLOSE)
        .forEach((handler) => handler());

      await expect(first).rejects.toThrow(
        'Transaction signing cancelled by user'
      );

      await flush();
      manager
        .getEventHandlers(SignEventsEnum.CONFIRM)
        .forEach((handler) => handler());

      const [signed] = await second;

      expect(signed.nonce).toBe(20n);
    });

    it('ignores a screen that finishes loading after the user moved on', async () => {
      const manager = SignTransactionsStateManager.getInstance();
      const shownNonces: number[] = [];
      const setScreenCommonData = jest
        .spyOn(manager, 'setScreenCommonData')
        .mockImplementation((commonData) => {
          shownNonces.push(Number(commonData.data));
        });
      const transactionsCount = jest
        .spyOn(manager, 'transactionsCount', 'get')
        .mockReturnValue(2);

      let releaseSecondScreen: () => void = () => {};

      (getCommonData as jest.Mock).mockImplementation(async (props) => {
        const nonce = getScreenNonce(props);

        if (nonce === 11 && shownNonces.length === 1) {
          await new Promise<void>((resolve) => (releaseSecondScreen = resolve));
        }

        return {
          commonData: {
            needsSigning: true,
            transactionsCount: 2,
            data: String(nonce)
          }
        };
      });

      const send = (event: SignEventsEnum) =>
        manager.getEventHandlers(event).forEach((handler) => handler());

      const signPromise = signTransactions({
        transactions: [createTransfer(10n), createTransfer(11n)],
        handleSign,
        guardTransactions
      });

      await flush();
      send(SignEventsEnum.NEXT);
      await flush();
      send(SignEventsEnum.BACK);
      await flush();
      releaseSecondScreen();
      await flush();

      expect(shownNonces).toEqual([10, 10]);

      send(SignEventsEnum.CLOSE);
      await expect(signPromise).rejects.toThrow();

      setScreenCommonData.mockRestore();
      transactionsCount.mockRestore();
    });
  });
});
