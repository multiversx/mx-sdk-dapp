import { clearTokenLogin } from 'store/actions/loginInfo/loginInfoActions';
import { addressSelector } from 'store/selectors/accountSelectors';
import { tokenLoginSelector } from 'store/selectors/loginInfoSelectors';
import { getState } from 'store/store';

// a stored login token without a logged in account belongs to a login that never completed
export const clearOrphanedTokenLogin = () => {
  try {
    const state = getState();

    if (tokenLoginSelector(state) && !addressSelector(state)) {
      clearTokenLogin();
    }
  } catch {
    // runs during bootstrap, before the store is guaranteed to be populated
  }
};
