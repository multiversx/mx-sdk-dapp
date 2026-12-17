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

  it.each([
    ['a zero-width space before the dot', 'claim at example\u200B.com'],
    ['a word joiner after the dot', 'claim at example.\u2060com'],
    ['a soft hyphen inside the domain', 'claim at exam\u00ADple.com'],
    ['an ideographic full stop', 'claim at example\u3002com'],
    ['a fullwidth full stop', 'claim at example\uFF0Ecom'],
    ['a halfwidth ideographic full stop', 'claim at example\uFF61com'],
    ['a one dot leader', 'claim at example\u2024com'],
    [
      'fullwidth letters',
      'claim at \uFF45\uFF58\uFF41\uFF4D\uFF50\uFF4C\uFF45.com'
    ]
  ])('flags a link hidden with %s', (_case, message) => {
    expect(getScamFlag({ message }).isSuspicious).toBe(true);
  });

  it.each([
    'claim at example{.}com',
    'claim at example<.>com',
    'claim at example [ . ] com',
    'claim at example ( dot ) com',
    'claim at example{dot}com',
    'claim at пример[.]рф',
    'claim at 例子(.)中国'
  ])('flags another spelling of a dot: %s', (message) => {
    expect(getScamFlag({ message }).isSuspicious).toBe(true);
  });

  it.each([
    'Thank you for the coffee',
    'Rent for March (2 rooms)',
    'gm [frens] see you soon',
    'Payment\u200B received, thanks',
    'Café ☕️ order #12',
    'Family 👨\u200D👩\u200D👧 trip'
  ])('does not flag ordinary text: %s', (message) => {
    expect(getScamFlag({ message }).isSuspicious).toBe(false);
  });

  it('keeps the message text as it was written', () => {
    const message = 'claim at example\u200B.com';

    expect(getScamFlag({ message }).textWithLinks).toBe(message);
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
