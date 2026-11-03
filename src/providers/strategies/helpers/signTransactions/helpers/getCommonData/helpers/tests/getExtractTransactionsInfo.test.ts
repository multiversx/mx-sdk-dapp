import { account, mockResponse, rest, server } from '__mocks__';
import { testNetwork } from '__mocks__/accountConfig';
import { Address, Transaction } from 'lib/sdkCore';
import { getMultiEsdtTransferData } from '../../../getMultiEsdtTransferData/getMultiEsdtTransferData';
import { getExtractTransactionsInfo } from '../getExtractTransactionsInfo';

const senderAddress = account.address;
const destinationAddress =
  'erd1x39tc3q3nn72ecjnmcz7x0qp09kp97t080x99dgyhx7zh95j0n4szskhlv';
const scamInfo = { type: 'scam', info: 'Known scam address' };

const createNftTransfer = (destination: string) =>
  new Transaction({
    nonce: 1n,
    value: 0n,
    sender: Address.newFromBech32(senderAddress),
    receiver: Address.newFromBech32(senderAddress),
    gasLimit: 1_000_000n,
    chainID: 'D',
    data: new TextEncoder().encode(
      [
        'ESDTNFTTransfer',
        Buffer.from('COLLECTION-a1b2c3').toString('hex'),
        '0f',
        '02',
        Address.newFromBech32(destination).toHex()
      ].join('@')
    )
  });

const extractInfo = (transaction: Transaction) => {
  const { allTransactions, parsedTransactionsByDataField } =
    getMultiEsdtTransferData([transaction]);

  const extractTransactionsInfo = getExtractTransactionsInfo({
    egldLabel: 'xEGLD',
    sender: senderAddress,
    address: senderAddress,
    apiAddress: testNetwork.apiAddress,
    parsedTransactionsByDataField
  });

  return extractTransactionsInfo(allTransactions[0]);
};

describe('getExtractTransactionsInfo', () => {
  afterEach(() => {
    server.resetHandlers();
  });

  it('runs the scam check on the destination encoded in the data field', async () => {
    server.use(
      rest.get(
        `${testNetwork.apiAddress}/accounts/${destinationAddress}`,
        mockResponse({ address: destinationAddress, scamInfo })
      )
    );

    const txInfo = await extractInfo(createNftTransfer(destinationAddress));

    expect(txInfo?.receiver).toBe(destinationAddress);
    expect(txInfo?.receiverScamInfo).toBe(scamInfo.info);
  });

  it('does not throw when the scam check fails', async () => {
    const destination =
      'erd1qqqqqqqqqqqqqpgqzw0d0tj25qme9e4ukverjjjqle6xamay0n4s5r0v9g';

    jest.spyOn(console, 'error').mockImplementation(() => null);

    server.use(
      rest.get(
        `${testNetwork.apiAddress}/accounts/${destination}`,
        (_req, res, ctx) => res(ctx.status(500))
      )
    );

    const txInfo = await extractInfo(createNftTransfer(destination));

    expect(txInfo?.receiver).toBe(destination);
    expect(txInfo?.receiverScamInfo).toBeNull();
  });
});
