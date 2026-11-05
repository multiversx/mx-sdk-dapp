import { providerLabels } from 'constants/providerFactory.constants';
import { Message } from 'lib/sdkCore';
import { PendingTransactionsEventsEnum } from 'managers/internal/PendingTransactionsStateManager/types/pendingTransactions.types';
import { ProviderFactory } from 'providers/ProviderFactory';
import {
  ProviderType,
  ProviderTypeEnum,
  ICustomProvider
} from 'providers/types/providerFactory.types';
import { setIsSidePanelOpen } from 'store/actions/ui/uiActions';
import { providerSettingsSelector } from 'store/selectors/configSelectors';
import { getState } from 'store/store';
import { SigningWarningsEnum } from 'types/enums.types';
import { getPendingTransactionsHandlers } from '../getPendingTransactionsHandlers';

type SignMessageWithModalPropsType<T> = {
  message: Message;
  handleSignMessage: (message: Message) => Promise<Message>;
  cancelAction?: () => Promise<T> | undefined;
  providerType: string;
};

const builtInProviderTypes: string[] = Object.values(ProviderTypeEnum);

const getProviderKey = (
  customProviders: ICustomProvider[],
  labels: Record<string, string>,
  providerType: string
): ProviderType => {
  const isKnownType =
    builtInProviderTypes.includes(providerType) ||
    customProviders.some((provider) => provider.type === providerType);

  if (isKnownType) {
    return providerType as ProviderType;
  }

  // callers used to pass the provider's label
  const typeOfLabel = Object.keys(labels).find(
    (type) => labels[type] === providerType
  );

  return (typeOfLabel as ProviderType) ?? ProviderTypeEnum.none;
};

export async function signMessage<T>({
  message,
  handleSignMessage,
  cancelAction,
  providerType
}: SignMessageWithModalPropsType<T>): Promise<Message> {
  const providerConfig = providerSettingsSelector(getState());

  if (providerConfig?.isSigningUiEnabled === false) {
    // Mark signing as in progress so idle state manager doesn't interfere
    setIsSidePanelOpen(true);

    try {
      const signedMessage = await handleSignMessage(message);
      return signedMessage;
    } finally {
      setIsSidePanelOpen(false);
    }
  }

  const { manager, onClose } = await getPendingTransactionsHandlers({
    cancelAction
  });

  const allProviders = Object.values(ProviderFactory.customProviders);
  const allCustomProviderLabels = allProviders.reduce(
    (acc, provider) => {
      acc[provider.type] = provider.name;
      return acc;
    },
    {} as Record<ProviderType, string>
  );

  const allProviderLabels = {
    ...providerLabels,
    ...allCustomProviderLabels
  };

  const closeWithCancel = async () => {
    try {
      await onClose({ shouldCancelAction: true });
    } catch (error) {
      console.error('Failed cancelling the signing action', error);
    }
  };

  return new Promise<Message>((resolve, reject) => {
    const handleClose = async () => {
      await closeWithCancel();
      reject({ message: SigningWarningsEnum.cancelled });
    };

    manager.subscribeToEventBus(
      PendingTransactionsEventsEnum.CLOSE,
      handleClose
    );

    const providerKey = getProviderKey(
      allProviders,
      allProviderLabels,
      providerType
    );

    manager.updateData({
      name: allProviderLabels[providerKey],
      type: providerKey
    });

    Promise.resolve()
      .then(() => handleSignMessage(message))
      .then(resolve)
      .catch(async (error) => {
        await closeWithCancel();
        reject(error);
      })
      .finally(() => manager.closeUI());
  });
}
