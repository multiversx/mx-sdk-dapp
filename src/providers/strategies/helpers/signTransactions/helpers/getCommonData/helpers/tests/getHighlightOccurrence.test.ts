import { getHighlightOccurrence } from '../getHighlightOccurrence';

const receiver = 'ab'.repeat(32);
const transfer = '544f4b454e2d313233343536@@01';
const otherTransfer = '414243442d313233343536@@02';

const getData = (...transfers: string[]) =>
  ['MultiESDTNFTTransfer', receiver, `0${transfers.length}`, ...transfers].join(
    '@'
  );

describe('getHighlightOccurrence', () => {
  it('points the second of two identical transfers to the second occurrence', () => {
    const data = getData(transfer, transfer);

    expect(
      getHighlightOccurrence({ data, highlight: transfer, transferIndex: 0 })
    ).toBe(0);
    expect(
      getHighlightOccurrence({ data, highlight: transfer, transferIndex: 1 })
    ).toBe(1);
  });

  it('is the first occurrence for a transfer that appears once', () => {
    const data = getData(otherTransfer, transfer);

    expect(
      getHighlightOccurrence({ data, highlight: transfer, transferIndex: 1 })
    ).toBe(0);
  });

  it('is the first occurrence for data that is not a multi-transfer', () => {
    expect(
      getHighlightOccurrence({
        data: 'ESDTTransfer@544f4b454e@01',
        highlight: 'ESDTTransfer@544f4b454e@01',
        transferIndex: 3
      })
    ).toBe(0);
  });
});
