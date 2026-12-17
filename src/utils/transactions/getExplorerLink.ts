let errorMessageDisplayed = false;

const ALLOWED_PROTOCOLS = ['http:', 'https:'];

function logError(error: string) {
  if (!errorMessageDisplayed) {
    console.error(error);
    errorMessageDisplayed = true;
  }
}

export function getExplorerLink({
  explorerAddress,
  to
}: {
  explorerAddress: string;
  to: string;
}) {
  try {
    // if a valid url is sent, return the original url
    const url = new URL(to);

    if (!ALLOWED_PROTOCOLS.includes(url.protocol)) {
      logError(`Unsupported protocol in explorer link: ${url.protocol}`);
      return '';
    }

    return url.href;
  } catch {
    if (to && !to.startsWith('/')) {
      logError(`Link not prepended by / : ${to}`);
      to = `/${to}`;
    }

    // "//host" and "/\\host" point to another host
    if (/^\/[/\\]/.test(to)) {
      logError(`Unsupported path in explorer link: ${to}`);
      return '';
    }

    if (!explorerAddress) {
      return to;
    }

    const link = `${explorerAddress}${to}`;

    try {
      if (!ALLOWED_PROTOCOLS.includes(new URL(link).protocol)) {
        logError(`Unsupported protocol in explorer link: ${link}`);
        return '';
      }
    } catch {
      logError(`Invalid explorer link: ${link}`);
      return '';
    }

    return link;
  }
}
