import { Address, Transaction } from 'lib/sdkCore';
import { getTransactionReceiver } from '../getTransactionReceiver';

const senderAddress =
  'erd1spyavw0956vq68xj8y4tenjpq2wd5a9p2c6j8gsz7ztyrnpxrruqzu66jx';
const destinationAddress =
  'erd1x39tc3q3nn72ecjnmcz7x0qp09kp97t080x99dgyhx7zh95j0n4szskhlv';
const collection = 'COLLECTION-a1b2c3';

const sender = Address.newFromBech32(senderAddress);
const destination = Address.newFromBech32(destinationAddress);
const otherAddress =
  'erd1qqqqqqqqqqqqqpgqpv09kfzry5y4sj05udcngesat07umyj70n4sa2c0rp';

const createTransaction = ({
  receiver = senderAddress,
  data
}: {
  receiver?: string;
  data: string;
}) =>
  new Transaction({
    nonce: 1n,
    value: 0n,
    sender,
    receiver: Address.newFromBech32(receiver),
    gasLimit: 1_000_000n,
    chainID: 'D',
    data: new TextEncoder().encode(data)
  });

const hex = (value: string) => Buffer.from(value).toString('hex');

const esdtNftTransferData = [
  'ESDTNFTTransfer',
  hex(collection),
  '0f',
  '02',
  destination.toHex()
].join('@');

const multiEsdtNftTransferData = [
  'MultiESDTNFTTransfer',
  destination.toHex(),
  '02',
  hex(collection),
  '0f',
  '02',
  hex('WEGLD-a28c59'),
  '',
  '0de0b6b3a7640000'
].join('@');

describe('getTransactionReceiver', () => {
  it('returns the outer receiver for a regular transaction', () => {
    const transaction = createTransaction({
      receiver: otherAddress,
      data: 'wrapEgld'
    });

    expect(getTransactionReceiver(transaction)).toBe(otherAddress);
  });

  it('returns the destination encoded in an ESDTNFTTransfer', () => {
    const transaction = createTransaction({ data: esdtNftTransferData });

    expect(getTransactionReceiver(transaction)).toBe(destinationAddress);
  });

  it('returns the destination encoded in a MultiESDTNFTTransfer', () => {
    const transaction = createTransaction({ data: multiEsdtNftTransferData });

    expect(getTransactionReceiver(transaction)).toBe(destinationAddress);
  });

  it('works with transactions created from a plain object', () => {
    const transaction = Transaction.newFromPlainObject({
      ...createTransaction({ data: esdtNftTransferData }).toPlainObject()
    });

    expect(getTransactionReceiver(transaction)).toBe(destinationAddress);
  });

  it('returns the outer receiver when it differs from the sender', () => {
    const transaction = createTransaction({
      receiver: otherAddress,
      data: esdtNftTransferData
    });

    expect(getTransactionReceiver(transaction)).toBe(otherAddress);
  });

  it('falls back to the outer receiver when the encoded destination is invalid', () => {
    const transaction = createTransaction({
      data: `MultiESDTNFTTransfer@zz@01@${hex(collection)}@0f@02`
    });

    expect(getTransactionReceiver(transaction)).toBe(senderAddress);
  });

  it('falls back to the outer receiver for an incomplete ESDTNFTTransfer', () => {
    const transaction = createTransaction({
      data: `ESDTNFTTransfer@${hex(collection)}@0f@02`
    });

    expect(getTransactionReceiver(transaction)).toBe(senderAddress);
  });
});
