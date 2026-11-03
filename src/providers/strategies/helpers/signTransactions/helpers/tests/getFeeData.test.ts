import { Address, Transaction } from 'lib/sdkCore';
import { getFeeData } from '../getFeeData';

const createTransaction = (data: Uint8Array) =>
  new Transaction({
    nonce: 1n,
    value: 0n,
    sender: Address.newFromBech32(
      'erd1spyavw0956vq68xj8y4tenjpq2wd5a9p2c6j8gsz7ztyrnpxrruqzu66jx'
    ),
    receiver: Address.newFromBech32(
      'erd1qqqqqqqqqqqqqpgqpv09kfzry5y4sj05udcngesat07umyj70n4sa2c0rp'
    ),
    gasLimit: 10_000_000n,
    chainID: 'D',
    data
  });

const data = 'ESDTTransfer@5745474c442d613238633539@0de0b6b3a7640000';

describe('getFeeData', () => {
  it('computes the same fee for Buffer and plain Uint8Array data', () => {
    const transaction = createTransaction(new TextEncoder().encode(data));
    const bufferTransaction = Transaction.newFromPlainObject(
      transaction.toPlainObject()
    );

    const fromUint8Array = getFeeData({ transaction });
    const fromBuffer = getFeeData({ transaction: bufferTransaction });

    expect(fromUint8Array.feeLimit).toBe(fromBuffer.feeLimit);
  });
});
