import { LoginHandlerType } from '../../UnlockPanelManager.types';
import { getIsSimpleLoginCallback } from '../getIsSimpleLoginCallback';

describe('getIsSimpleLoginCallback tests', () => {
  it('should return true for a function with zero parameters', () => {
    const simpleCallback: LoginHandlerType = () => {};

    const result = getIsSimpleLoginCallback(simpleCallback);

    expect(result).toBe(true);
  });

  it('should return false for a function with one parameter', () => {
    const loginHandler: LoginHandlerType = async (_props: {
      type: string;
      anchor?: HTMLElement;
    }) => {};
    const result = getIsSimpleLoginCallback(loginHandler);

    expect(result).toBe(false);
  });

  it('treats a handler whose only parameter has a default value as a callback', () => {
    const loginHandler = async (_props: unknown = {}) => {};

    expect(getIsSimpleLoginCallback(loginHandler)).toBe(true);
  });

  it('follows the explicit option over the parameter count', () => {
    const loginHandler = async (_props: unknown = {}) => {};

    expect(getIsSimpleLoginCallback(loginHandler, true)).toBe(false);
    expect(getIsSimpleLoginCallback(() => {}, false)).toBe(true);
  });
});
