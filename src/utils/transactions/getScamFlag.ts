import * as linkify from 'linkifyjs';
import {
  SuspiciousLinkType,
  SuspiciousLinkPropsType,
  TextWithLinksType
} from 'types/suspiciousLink.types';

export const getTextWithLinks = (text: string): TextWithLinksType => {
  const links = linkify.find(text);

  // If no links are present in the text, return the text unmodified
  if (!links.length) {
    return {
      textWithLinks: text,
      hasLinks: false
    };
  }

  let textWithLinks = text;

  // Replace the previous links in text with normalized links
  for (const link of links) {
    const previousLink = text.substring(link.start, link.end);
    textWithLinks = textWithLinks.replace(previousLink, link.value);
  }

  return {
    textWithLinks,
    hasLinks: true
  };
};

// links written so that they are not recognised as links, e.g. "domain[.]com", "domain ( dot ) com" or "hxxps://"
const OBFUSCATED_LINK =
  /hxxps?:\/\/|[\p{L}\p{N}]\s*[[({<]\s*(?:\.|dot)\s*[\])}>]\s*[\p{L}\p{N}]/iu;

// characters that render as nothing
const IGNORABLE_CHARACTERS = /[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu;

// full stops that browsers read as "." in a domain
const DOT_LOOKALIKES = /[\u2024\u3002\uFE52\uFF0E\uFF61]/gu;

const getLinkDetectionText = (text: string) =>
  text
    .normalize('NFKC')
    .replace(IGNORABLE_CHARACTERS, '')
    .replace(DOT_LOOKALIKES, '.');

/**
 * @description It checks if an asset contains suspicious info
 * If it contains text with links inside, it contains scam info, or it is marked as NSFW,
 * then it has suspicious info and may be a scam
 */
export const getScamFlag = ({
  message,
  scamInfo,
  isNsfw,
  verified,
  messagePrefix = 'Message hidden due to suspicious content - '
}: SuspiciousLinkPropsType): SuspiciousLinkType => {
  // a reported asset stays flagged even when it is verified
  if (verified && !scamInfo) {
    return {
      message: '',
      textWithLinks: '',
      isSuspicious: false
    };
  }

  const outputMessage = `${messagePrefix}${
    scamInfo?.info ?? 'suspicious content'
  }`;
  const { textWithLinks, hasLinks } = getTextWithLinks(message);
  const detectionText = getLinkDetectionText(message ?? '');
  const hasHiddenLink =
    detectionText !== message && getTextWithLinks(detectionText).hasLinks;
  const hasObfuscatedLink = OBFUSCATED_LINK.test(detectionText);

  if (hasLinks || hasHiddenLink || hasObfuscatedLink || isNsfw || scamInfo) {
    return {
      message: outputMessage,
      textWithLinks,
      isSuspicious: true
    };
  }

  return {
    message: '',
    textWithLinks,
    isSuspicious: false
  };
};
