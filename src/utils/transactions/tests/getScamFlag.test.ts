import { getScamFlag } from '../getScamFlag';

const scamInfo = { type: 'scam', info: 'Reported by the community' };

describe('getScamFlag', () => {
  it('does not flag a plain message', () => {
    expect(getScamFlag({ message: 'Thank you' }).isSuspicious).toBe(false);
  });

  it('flags a message with a link', () => {
    expect(getScamFlag({ message: 'claim at example.com' }).isSuspicious).toBe(
      true
    );
  });

  it.each([
    'claim at example[.]com',
    'claim at example(.)com',
    'claim at example [dot] com',
    'claim at hxxps://example'
  ])('flags a link written so it is not recognised: %s', (message) => {
    expect(getScamFlag({ message }).isSuspicious).toBe(true);
  });

  it('does not flag a verified asset without a report', () => {
    expect(
      getScamFlag({ message: 'visit example.com', verified: true }).isSuspicious
    ).toBe(false);
  });

  it('flags a verified asset that was reported', () => {
    const result = getScamFlag({
      message: 'Thank you',
      verified: true,
      scamInfo
    });

    expect(result.isSuspicious).toBe(true);
    expect(result.message).toContain(scamInfo.info);
  });
});
