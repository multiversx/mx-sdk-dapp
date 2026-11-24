type RequestErrorType = {
  message?: unknown;
  response?: { status?: unknown };
  config?: { url?: unknown; baseURL?: unknown };
};

const withoutQuery = (url: string) => url.split(/[?#]/)[0];

const getRequestUrl = (config?: RequestErrorType['config']) => {
  const url = typeof config?.url === 'string' ? config.url : '';
  const baseURL = typeof config?.baseURL === 'string' ? config.baseURL : '';

  if (!url) {
    return withoutQuery(baseURL);
  }

  if (!baseURL || /^[a-z][a-z\d+.-]*:/i.test(url)) {
    return withoutQuery(url);
  }

  return withoutQuery(
    `${baseURL.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`
  );
};

// the message, status and url of a failed request, without its headers or query
export const getErrorLogDetails = (error: unknown): string => {
  if (typeof error === 'string') {
    return error;
  }

  if (error == null || typeof error !== 'object') {
    return String(error);
  }

  const { message, response, config } = error as RequestErrorType;
  const status = response?.status;
  const url = getRequestUrl(config);

  return [
    typeof message === 'string' ? message : 'Unknown error',
    typeof status === 'number' ? `(status ${status})` : '',
    url
  ]
    .filter(Boolean)
    .join(' ');
};
