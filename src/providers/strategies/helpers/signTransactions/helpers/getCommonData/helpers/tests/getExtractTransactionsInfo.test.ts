import { getAccountFromApi } from 'apiCalls/account/getAccountFromApi';
import { getScamAddressData } from 'apiCalls/account/getScamAddressData';
import { Address, Transaction } from 'lib/sdkCore';
import { SigningErrorsEnum } from 'types/enums.types';
import {
  clearFlaggedReceivers,
  getExtractTransactionsInfo
} from '../getExtractTransactionsInfo';

jest.mock('apiCalls/account/getScamAddressData');
jest.mock('apiCalls/account/getAccountFromApi');

const sender = Address.newFromHex('11'.repeat(32));
const destination = Address.newFromHex('44'.repeat(32));

const createMultiTransfer = () =>
  new Transaction({
    nonce: 1n,
    value: 0n,
    sender,
    receiver: sender,
    gasLimit: 1_000_000n,
    chainID: 'D',
    data: new Uint8Array(
      Buffer.from(
        `MultiESDTNFTTransfer@${destination.toHex()}@01@544f4b454e2d313233343536@@01`
      )
    )
  });

const otherAccount = Address.newFromHex('22'.repeat(32));
const contract = Address.newFromHex(`${'00'.repeat(8)}0500${'33'.repeat(22)}`);

const extract = (
  transaction: Transaction,
  {
    address = sender.toBech32(),
    apiAddress = 'https://devnet-api.multiversx.com'
  } = {}
) =>
  getExtractTransactionsInfo({
    egldLabel: 'EGLD',
    apiAddress,
    sender: transaction.sender.toBech32(),
    address,
    parsedTransactionsByDataField: {}
  })({ transaction, transactionIndex: 0, needsSigning: true });

const createTransfer = ({
  from = sender,
  relayer
}: { from?: Address; relayer?: Address } = {}) =>
  new Transaction({
    nonce: 1n,
    value: 1n,
    sender: from,
    receiver: destination,
    gasLimit: 50_000n,
    chainID: 'D',
    ...(relayer ? { relayer } : {})
  });

describe('getExtractTransactionsInfo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearFlaggedReceivers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('sender', () => {
    it('refuses another sender whose account could not be fetched', async () => {
      (getAccountFromApi as jest.Mock).mockResolvedValue(null);

      await expect(
        extract(createTransfer({ from: otherAccount }))
      ).rejects.toThrow(SigningErrorsEnum.senderDifferentThanLoggedInAddress);
    });

    it('accepts a contract sender whose account could not be fetched', async () => {
      (getAccountFromApi as jest.Mock).mockResolvedValue(null);

      await expect(
        extract(createTransfer({ from: contract }))
      ).resolves.toMatchObject({ receiver: destination.toBech32() });
    });
  });

  describe('relayer', () => {
    it('refuses to relay a transaction of another account', async () => {
      (getAccountFromApi as jest.Mock).mockResolvedValue({
        address: otherAccount.toBech32(),
        activeGuardianAddress: sender.toBech32()
      });

      await expect(
        extract(createTransfer({ from: otherAccount, relayer: sender }))
      ).rejects.toThrow(SigningErrorsEnum.relayerForDifferentSender);
    });

    const runAsMultisigSession = (transaction: Transaction) =>
      getExtractTransactionsInfo({
        egldLabel: 'EGLD',
        apiAddress: 'https://devnet-api.multiversx.com',
        sender: transaction.sender.toBech32(),
        address: contract.toBech32(),
        signerAddress: sender.toBech32(),
        parsedTransactionsByDataField: {}
      })({ transaction, transactionIndex: 0, needsSigning: true });

    it('refuses it when the signer of the session relays another account', async () => {
      (getAccountFromApi as jest.Mock).mockResolvedValue(null);
      const otherContract = Address.newFromHex(
        `${'00'.repeat(8)}0500${'44'.repeat(22)}`
      );

      await expect(
        runAsMultisigSession(
          createTransfer({ from: otherContract, relayer: sender })
        )
      ).rejects.toThrow(SigningErrorsEnum.relayerForDifferentSender);
    });

    it('lets the signer relay a transaction of the session account', async () => {
      await expect(
        runAsMultisigSession(
          createTransfer({ from: contract, relayer: sender })
        )
      ).resolves.toMatchObject({ relayer: sender.toBech32() });
    });

    it('returns the relayer of an own transaction', async () => {
      await expect(
        extract(createTransfer({ relayer: otherAccount }))
      ).resolves.toMatchObject({ relayer: otherAccount.toBech32() });
    });

    it('returns no relayer for a transaction that is not relayed', async () => {
      await expect(extract(createTransfer())).resolves.toMatchObject({
        relayer: null
      });
    });
  });

  describe('flagged receivers', () => {
    it('checks the receiver again on another api', async () => {
      (getScamAddressData as jest.Mock).mockResolvedValueOnce({
        scamInfo: { type: 'scam', info: 'Reported address' }
      });
      await extract(createTransfer());

      (getScamAddressData as jest.Mock).mockResolvedValueOnce(null);
      const result = await extract(createTransfer(), {
        apiAddress: 'https://api.multiversx.com'
      });

      expect(getScamAddressData).toHaveBeenCalledTimes(2);
      expect(result?.receiverScamInfo).toBeNull();
    });

    it('forgets flagged receivers when cleared', async () => {
      (getScamAddressData as jest.Mock).mockResolvedValue({
        scamInfo: { type: 'scam', info: 'Reported address' }
      });
      await extract(createTransfer());

      clearFlaggedReceivers();
      await extract(createTransfer());

      expect(getScamAddressData).toHaveBeenCalledTimes(2);
    });
  });

  it('checks and returns the embedded destination of a transfer sent to self', async () => {
    (getScamAddressData as jest.Mock).mockResolvedValue({
      scamInfo: { type: 'scam', info: 'Reported address' }
    });

    const result = await extract(createMultiTransfer());

    expect(getScamAddressData).toHaveBeenCalledWith(
      expect.objectContaining({ addressToVerify: destination.toBech32() })
    );
    expect(result?.receiver).toBe(destination.toBech32());
    expect(result?.receiverScamInfo).toBe('Reported address');
  });

  it('does not fail when the address check fails', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => null);
    (getScamAddressData as jest.Mock).mockRejectedValue(
      Object.assign(new Error('Network Error'), {
        config: { headers: { Authorization: 'Bearer secret-token' } }
      })
    );

    const transaction = createMultiTransfer();
    transaction.receiver = sender;
    transaction.data = new Uint8Array(
      Buffer.from(
        `MultiESDTNFTTransfer@${'55'.repeat(32)}@01@544f4b454e2d313233343536@@01`
      )
    );

    await expect(extract(transaction)).resolves.toMatchObject({
      receiverScamInfo: null
    });
    expect(consoleError).toHaveBeenCalled();
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain(
      'secret-token'
    );

    consoleError.mockRestore();
  });
});
