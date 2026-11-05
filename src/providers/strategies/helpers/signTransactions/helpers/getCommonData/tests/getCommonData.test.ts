import { account, mockResponse, rest, server } from '__mocks__';
import {
  testAddress,
  testNetwork,
  testReceiver
} from '__mocks__/accountConfig';
import { testToken } from '__mocks__/data/testToken';
import { tokenDataStorage } from 'apiCalls/tokens/tokenDataStorage';
import { Transaction } from 'lib/sdkCore';
import {
  MultiSignTransactionType,
  TransactionDataTokenType
} from 'types/transactions.types';
import { getMultiEsdtTransferData } from '../../getMultiEsdtTransferData/getMultiEsdtTransferData';
import { getCommonData, GetCommonDataPropsType } from '../getCommonData';
import { mockGetCommonDataInput } from './mockGetCommonDataInput';

const allTransactions: MultiSignTransactionType[] =
  mockGetCommonDataInput.allTransactions.map((tx) => ({
    ...tx,
    transaction: Transaction.newFromPlainObject(tx.transaction)
  }));

const parsedTransactionsByDataField =
  mockGetCommonDataInput.parsedTransactionsByDataField as Record<
    string,
    TransactionDataTokenType
  >;

const mockData: GetCommonDataPropsType = {
  ...mockGetCommonDataInput,
  gasPriceData: {
    gasPriceOption: 0,
    initialGasPrice: 0
  },
  allTransactions,
  parsedTransactionsByDataField
};

jest.mock('methods/network/getExplorerAddress', () => ({
  getExplorerAddress: jest.fn(() => 'https://devnet-explorer.multiversx.com')
}));

describe('getCommonData tests', () => {
  afterEach(() => {
    server.resetHandlers();
  });

  it('should return the common data without ppu', async () => {
    const commonData = await getCommonData({
      ...mockData,
      gasPriceData: { gasPriceOption: 1000000000, initialGasPrice: 1000000000 }
    });

    expect(commonData).toStrictEqual({
      commonData: {
        currentIndex: 0,
        currentIndexToSign: 0,
        data: 'wrapEgld',
        egldLabel: 'xEGLD',
        feeInFiatLimit: '$0.0018',
        feeLimit: '0.00010338',
        gasLimit: '4,200,000',
        gasPrice: '0.000000001',
        gasPriceOption: 1000000000,
        gasPriceOptions: [
          {
            label: 'Standard',
            value: 1000000000
          },
          {
            label: 'Fast',
            value: 1050000000
          },
          {
            label: 'Faster',
            value: 1100000000
          }
        ],
        decodedData: {
          decimal: {
            displayValue: 'NaN',
            highlight: null,
            validationWarnings: []
          },
          raw: {
            displayValue: 'wrapEgld',
            highlight: null,
            validationWarnings: []
          },
          smart: {
            displayValue: 'wrapEgld',
            highlight: null,
            validationWarnings: []
          },
          text: {
            displayValue: '',
            highlight: null,
            validationWarnings: []
          }
        },
        highlight: null,
        isEditable: true,
        needsSigning: true,
        providerName: '',
        receiver:
          'erd1qqqqqqqqqqqqqpgqpv09kfzry5y4sj05udcngesat07umyj70n4sa2c0rp',
        scCall: null,
        tokenType: 'FungibleESDT',
        transactionsCount: 4,
        address:
          'erd1dm9uxpf5awkn7uhju7zjn9lde0dhahy0qaxqqlu26xcuuw27qqrsqfmej3',
        explorerLink:
          'https://devnet-explorer.multiversx.com/accounts/erd1dm9uxpf5awkn7uhju7zjn9lde0dhahy0qaxqqlu26xcuuw27qqrsqfmej3',
        origin: 'http://localhost',
        sender: testAddress,
        username: undefined
      },
      fungibleTransaction: null,
      tokenTransaction: {
        amount: '1',
        identifier: 'xEGLD',
        usdValue: '≈ $17.82'
      }
    });
  });
  it('shows the origin that asked for the signature', async () => {
    const { commonData } = await getCommonData({
      ...mockData,
      origin: 'https://child.example.com'
    });

    expect(commonData.origin).toBe('https://child.example.com');
  });

  it('should work for transactions signed by guardian', async () => {
    // Use MSW to intercept the request to testNetwork.apiAddress
    server.use(
      rest.get(
        `${testNetwork.apiAddress}/accounts/${testAddress}`, // fetching the account of the sender
        mockResponse({
          ...account,
          address: testAddress,
          activeGuardianAddress: testReceiver,
          activeGuardianActivationEpoch: 351,
          activeGuardianServiceUid: 'MultiversXSafeguard'
        })
      )
    );
    const customMockData = {
      ...mockData,
      allTransactions: [
        // keep one transaction
        {
          ...mockGetCommonDataInput.allTransactions[0],
          transaction: Transaction.newFromPlainObject(
            mockGetCommonDataInput.allTransactions[0].transaction
          )
        }
      ],
      address: testReceiver // we are logged in as the guardianAddress
    };
    const commonData = await getCommonData(customMockData);
    expect(commonData.commonData.address).toBe(testReceiver);
  });
});

describe('when the gas limit is updated', () => {
  const transactionsToModify: MultiSignTransactionType[] =
    mockGetCommonDataInput.allTransactions.map((tx) => ({
      ...tx,
      transaction: Transaction.newFromPlainObject(tx.transaction)
    }));

  const updatedTransactions = [...transactionsToModify].map((tx, i) => {
    if (i === 0) {
      tx.transaction.gasLimit = BigInt(20_700_000);
      return tx;
    }
    tx.transaction.gasLimit = BigInt(520_000_000);
    return tx;
  });

  const networkWithGasStationMetadata = {
    ...mockData.network,
    gasStationMetadata: [
      {
        fast: 11_760_000,
        faster: 19_287_760
      },
      {
        fast: 11_760_000,
        faster: 19_287_760
      },
      {
        fast: 11_760_000,
        faster: 19_287_760
      }
    ]
  };

  it('should return the common data with ppu for first transaction', async () => {
    const commonData = await getCommonData({
      ...mockData,
      gasPriceData: {
        initialGasPrice: 20_700_000,
        gasPriceOption: 20_700_000
      },
      allTransactions: updatedTransactions,
      network: networkWithGasStationMetadata
    });

    expect(commonData).toStrictEqual({
      commonData: {
        currentIndex: 0,
        currentIndexToSign: 0,
        data: 'wrapEgld',
        decodedData: {
          decimal: {
            displayValue: 'NaN',
            highlight: null,
            validationWarnings: []
          },
          raw: {
            displayValue: 'wrapEgld',
            highlight: null,
            validationWarnings: []
          },
          smart: {
            displayValue: 'wrapEgld',
            highlight: null,
            validationWarnings: []
          },
          text: {
            displayValue: '',
            highlight: null,
            validationWarnings: []
          }
        },
        egldLabel: 'xEGLD',
        feeInFiatLimit: '$0.0001',
        feeLimit: '0.000005555466',
        gasLimit: '20,700,000',
        gasPrice: '0.0000000000207',
        highlight: null,
        isEditable: true,
        needsSigning: true,
        gasPriceOption: 20700000,
        gasPriceOptions: [
          {
            label: 'Standard',
            value: 20700000
          },
          {
            label: 'Fast',
            value: 1000000000
          },
          {
            label: 'Faster',
            value: 1487654191
          }
        ],
        providerName: '',
        receiver:
          'erd1qqqqqqqqqqqqqpgqpv09kfzry5y4sj05udcngesat07umyj70n4sa2c0rp',
        scCall: null,
        tokenType: 'FungibleESDT',
        transactionsCount: 4,
        address:
          'erd1dm9uxpf5awkn7uhju7zjn9lde0dhahy0qaxqqlu26xcuuw27qqrsqfmej3',
        explorerLink:
          'https://devnet-explorer.multiversx.com/accounts/erd1dm9uxpf5awkn7uhju7zjn9lde0dhahy0qaxqqlu26xcuuw27qqrsqfmej3',
        origin: 'http://localhost',
        sender: testAddress,
        username: undefined
      },

      fungibleTransaction: null,
      tokenTransaction: {
        amount: '1',
        identifier: 'xEGLD',
        usdValue: '≈ $17.82'
      }
    });
  });

  it('should return the common data with ppu for second transaction', async () => {
    const commonData = await getCommonData({
      ...mockData,
      currentScreenIndex: 3,
      gasPriceData: {
        initialGasPrice: 1000000000,
        gasPriceOption: 1000000000
      },
      allTransactions: updatedTransactions,
      network: networkWithGasStationMetadata
    });

    expect(commonData).toStrictEqual({
      commonData: {
        currentIndex: 3,
        currentIndexToSign: 0,
        data: 'MultiESDTNFTTransfer@00000000000000000500139ed7ae4aa03792e6bcb332394a40fe746eefa47ceb@02@5745474c442d613238633539@@0de0b6b3a7640000@4d45582d613635396430@@e177704bc43f9bee3106@6164644c6971756964697479@0dbd2fc137a30000@df363e8872ed0d9235a7',
        egldLabel: 'xEGLD',
        feeInFiatLimit: '$0.0998',
        feeLimit: '0.005601445',
        gasLimit: '520,000,000',
        decodedData: {
          raw: {
            displayValue:
              'MultiESDTNFTTransfer@00000000000000000500139ed7ae4aa03792e6bcb332394a40fe746eefa47ceb@02@5745474c442d613238633539@@0de0b6b3a7640000@4d45582d613635396430@@e177704bc43f9bee3106@6164644c6971756964697479@0dbd2fc137a30000@df363e8872ed0d9235a7',
            validationWarnings: [],
            highlight:
              '6164644c6971756964697479@0dbd2fc137a30000@df363e8872ed0d9235a7'
          },
          text: {
            displayValue:
              'MultiESDTNFTTransfer@\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0005\u0000\u0013�׮J�7�漳29J@�tn�|�@\u0002@WEGLD-a28c59@@\rඳ�d\u0000\u0000@MEX-a659d0@@�wpK�?��1\u0006@addLiquidity@\r�/�7�\u0000\u0000@�6>�r�\r�5�',
            validationWarnings: [],
            highlight: 'addLiquidity@\r�/�7�\u0000\u0000@�6>�r�\r�5�'
          },
          decimal: {
            displayValue:
              'MultiESDTNFTTransfer@122606984161813630683000759836492172880332059259659648235@2@27008948430895953375700137273@@1000000000000000000@364901398363583379235888@@1064735712967374589014278@30141412180830754292089058425@990000000000000000@1054088355837700843124135',
            validationWarnings: [],
            highlight:
              '30141412180830754292089058425@990000000000000000@1054088355837700843124135'
          },
          smart: {
            displayValue:
              'MultiESDTNFTTransfer@erd1qqqqqqqqqqqqqpgqzw0d0tj25qme9e4ukverjjjqle6xamay0n4s5r0v9g@2@WEGLD-a28c59@@1000000000000000000@MEX-a659d0@@1064735712967374589014278@addLiquidity@990000000000000000@1054088355837700843124135',
            validationWarnings: [],
            highlight:
              'addLiquidity@990000000000000000@1054088355837700843124135'
          }
        },
        gasPrice: '0.000000001',
        highlight:
          '6164644c6971756964697479@0dbd2fc137a30000@df363e8872ed0d9235a7',
        isEditable: true,
        needsSigning: true,
        gasPriceOption: 1000000000,
        gasPriceOptions: [
          {
            label: 'Standard',
            value: 1000000000
          },
          {
            label: 'Fast',
            value: 1091718297
          },
          {
            label: 'Faster',
            value: 1790544261
          }
        ],
        providerName: '',
        receiver:
          'erd1qqqqqqqqqqqqqpgqzw0d0tj25qme9e4ukverjjjqle6xamay0n4s5r0v9g',
        scCall: 'addLiquidity',
        tokenType: 'FungibleESDT',
        transactionsCount: 4,
        address:
          'erd1dm9uxpf5awkn7uhju7zjn9lde0dhahy0qaxqqlu26xcuuw27qqrsqfmej3',
        explorerLink:
          'https://devnet-explorer.multiversx.com/accounts/erd1dm9uxpf5awkn7uhju7zjn9lde0dhahy0qaxqqlu26xcuuw27qqrsqfmej3',
        origin: 'http://localhost',
        sender: testAddress,
        username: undefined
      },
      fungibleTransaction: null,
      tokenTransaction: {
        amount: '0',
        identifier: 'xEGLD',
        usdValue: '= $0.00'
      }
    });
  });

  it('shows the token the transaction moves when the API describes another one', async () => {
    await tokenDataStorage.clear();
    server.use(
      rest.get(
        `${testNetwork.apiAddress}/tokens/WEGLD-a28c59`,
        mockResponse({ ...testToken, identifier: 'OTHER-a1b2c3', decimals: 0 })
      )
    );

    const { tokenTransaction } = await getCommonData({
      ...mockData,
      currentScreenIndex: 1,
      gasPriceData: {
        initialGasPrice: 1000000000,
        gasPriceOption: 1000000000
      },
      allTransactions: updatedTransactions,
      network: networkWithGasStationMetadata
    });

    expect(tokenTransaction).toEqual(
      expect.objectContaining({ identifier: 'WEGLD-a28c59', amount: '1' })
    );
  });
});

describe('EGLD value on token screens', () => {
  const tokenHex = Buffer.from('WEGLD-a28c59').toString('hex');
  const fiveEgld = '5000000000000000000';

  const getScreens = (transactions: { data: string; value: string }[]) =>
    getMultiEsdtTransferData(
      transactions.map(({ data, value }, index) =>
        Transaction.newFromPlainObject({
          ...mockGetCommonDataInput.allTransactions[0].transaction,
          nonce: 598 + index,
          value,
          data: Buffer.from(data).toString('base64')
        })
      )
    );

  const getScreenData = async (
    transactions: { data: string; value: string }[],
    currentScreenIndex = 0
  ) => {
    return getCommonData({
      ...mockData,
      ...getScreens(transactions),
      currentScreenIndex
    });
  };

  it('shows the value as EGLD when the function only starts like a token transfer', async () => {
    const { tokenTransaction, commonData } = await getScreenData([
      { data: `ESDTTransferFoo@${tokenHex}@01`, value: fiveEgld }
    ]);

    expect(tokenTransaction).toEqual(
      expect.objectContaining({ identifier: 'xEGLD', amount: '5' })
    );
    expect(commonData.egldValue).toBeUndefined();
  });

  it('shows a non-zero value next to the token amount', async () => {
    const { tokenTransaction, commonData } = await getScreenData([
      { data: `ESDTTransfer@${tokenHex}@01`, value: fiveEgld }
    ]);

    expect(tokenTransaction?.identifier).toBe('WEGLD-a28c59');
    expect(commonData.egldValue).toEqual({
      amount: '5',
      usdValue: '≈ $89.10'
    });
  });

  it('does not add a value field when the value is zero', async () => {
    const { commonData } = await getScreenData([
      { data: `ESDTTransfer@${tokenHex}@01`, value: '0' }
    ]);

    expect(commonData.egldValue).toBeUndefined();
  });

  it('does not use token info parsed from another transaction in the batch', async () => {
    const receiverHex = 'ab'.repeat(32);
    const transferData = `${tokenHex}@@01`;

    const { tokenTransaction } = await getScreenData(
      [
        {
          data: `MultiESDTNFTTransfer@${receiverHex}@01@${transferData}`,
          value: '0'
        },
        { data: transferData, value: fiveEgld }
      ],
      1
    );

    expect(tokenTransaction).toEqual(
      expect.objectContaining({ identifier: 'xEGLD', amount: '5' })
    );
  });
});
