import { isWindowAvailable } from './isWindowAvailable';

// same rule as the webview provider's platform detection, so both agree on being framed
export const getIsInIframe = (): boolean => {
  try {
    if (!isWindowAvailable()) {
      return false;
    }

    return window.self !== window.top;
  } catch (_error) {
    return true;
  }
};
