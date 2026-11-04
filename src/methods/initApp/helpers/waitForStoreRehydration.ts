import { REHYDRATE_STORE_TIMEOUT } from 'constants/storage.constants';
import { defaultStorageCallback, StorageCallback } from 'store/storage';
import { StoreApi } from 'store/store';

const REHYDRATE_TIMEOUT_SECONDS = REHYDRATE_STORE_TIMEOUT / 1000;

export async function waitForStoreRehydration({
  store,
  getStorageCallback
}: {
  store: StoreApi;
  getStorageCallback: StorageCallback;
}): Promise<boolean> {
  // Wait for store rehydration when using async storage (like React Native AsyncStorage)
  // This ensures the store is fully populated before restoreProvider() executes
  if (getStorageCallback === defaultStorageCallback) {
    return true;
  }

  try {
    await new Promise<void>((resolve, reject) => {
      if (store.persist.hasHydrated()) {
        resolve();
      }

      store.persist.onFinishHydration(() => {
        resolve();
      });

      setTimeout(() => {
        reject();
      }, REHYDRATE_STORE_TIMEOUT);
    });

    return true;
  } catch (error: any) {
    console.warn(
      `Store rehydration timed out after ${REHYDRATE_TIMEOUT_SECONDS} seconds. Continuing initialization...`,
      error?.message
    );
    return false;
  }
}

// resolves when a rehydration that outlived the wait above finishes
export const waitForLateStoreRehydration = (store: StoreApi) =>
  new Promise<void>((resolve) => {
    if (store.persist.hasHydrated()) {
      resolve();
      return;
    }

    const unsubscribe = store.persist.onFinishHydration(() => {
      unsubscribe();
      resolve();
    });
  });
