import { GAS_PRICE } from 'constants/mvx.constants';
import { UITagsEnum } from 'constants/UITags.enum';
import { Transaction } from 'lib/sdkCore';
import { MvxSignTransactionsPanel } from 'lib/sdkDappUi';
import { NftEnumType } from 'types/tokens.types';
import {
  FungibleTransactionType,
  ISignTransactionsPanelData,
  SignEventsEnum,
  TokenType,
  ISignTransactionsPanelCommonData
} from './types/signTransactionsPanel.types';
import { SidePanelBaseManager } from '../SidePanelBaseManager/SidePanelBaseManager';

export class SignTransactionsStateManager extends SidePanelBaseManager<
  MvxSignTransactionsPanel,
  ISignTransactionsPanelData,
  SignEventsEnum
> {
  private static instance: SignTransactionsStateManager;

  private readonly handleCloseEvent = () => this.closeUI();
  public readonly addressesPerPage = 10;

  private readonly _gasPriceOptionMap = new WeakMap<
    Transaction,
    {
      initialGasPrice: number;
      gasPriceOption: number;
    }
  >();

  protected initialData: ISignTransactionsPanelData = {
    commonData: {
      transactionsCount: 0,
      currentIndexToSign: 0,
      egldLabel: '',
      currentIndex: 0,
      gasPriceOption: 0,
      gasPriceOptions: [],
      address: '',
      origin: ''
    },
    tokenTransaction: null,
    nftTransaction: null,
    sftTransaction: null
  };

  public static getInstance(): SignTransactionsStateManager {
    if (!SignTransactionsStateManager.instance) {
      SignTransactionsStateManager.instance =
        new SignTransactionsStateManager();
    }
    return SignTransactionsStateManager.instance;
  }

  constructor() {
    super({
      uiDataUpdateEvent: SignEventsEnum.DATA_UPDATE,
      uiTag: UITagsEnum.SIGN_TRANSACTIONS_PANEL
    });
    this.data = { ...this.initialData };
  }

  get transactionsCount() {
    return this.data.commonData.transactionsCount;
  }

  public initializeGasPriceMap(transactions: Transaction[]) {
    transactions
      .filter((tx) => tx != null)
      .forEach((transaction) => {
        const initialGasPrice = transaction
          ? Number(transaction.gasPrice)
          : GAS_PRICE;

        // creates a snapshot of the initial gas prices for each transaction
        // so user can revert to the initial gas price if they modify it
        this.updateGasPriceMap({
          transaction,
          gasPriceOption: initialGasPrice,
          initialGasPrice
        });
      });

    const gasPriceOption = Number(transactions[0]?.gasPrice) || GAS_PRICE;

    this.updateCommonData({ gasPriceOption });
  }

  public updateGasPriceMap({
    transaction,
    gasPriceOption,
    initialGasPrice
  }: {
    transaction: Transaction;
    initialGasPrice?: number;
    gasPriceOption: number;
  }) {
    const current = this.getGasPriceData(transaction);

    this._gasPriceOptionMap.set(transaction, {
      initialGasPrice: initialGasPrice || current.initialGasPrice,
      gasPriceOption
    });
  }

  public getGasPriceData(transaction: Transaction) {
    const gasPrice = Number(transaction.gasPrice) || GAS_PRICE;

    return (
      this._gasPriceOptionMap.get(transaction) ?? {
        initialGasPrice: gasPrice,
        gasPriceOption: gasPrice
      }
    );
  }

  public updateCommonData(
    newCommonData: Partial<ISignTransactionsPanelCommonData>
  ): void {
    this.data.commonData = {
      ...this.data.commonData,
      ...newCommonData
    };
    this.notifyDataUpdate();
  }

  // replaces the data of the previous screen instead of merging into it
  public setScreenCommonData(
    commonData: ISignTransactionsPanelCommonData
  ): void {
    this.data.commonData = {
      ...this.initialData.commonData,
      ...commonData
    };
    this.notifyDataUpdate();
  }

  public updateIsLoading(newState: boolean) {
    this.data.isLoading = newState;

    this.notifyDataUpdate();
  }

  public updateTokenTransaction(
    tokenData: ISignTransactionsPanelData['tokenTransaction']
  ): void {
    this.data.tokenTransaction = tokenData;
    this.data.sftTransaction = null;
    this.data.nftTransaction = null;

    this.notifyDataUpdate();
  }

  public updateNonFungibleTransaction(
    type: TokenType,
    fungibleData: FungibleTransactionType
  ): void {
    switch (type) {
      case NftEnumType.NonFungibleESDT:
        this.data.nftTransaction = fungibleData;
        this.data.tokenTransaction = null;
        this.data.sftTransaction = null;
        break;
      case NftEnumType.SemiFungibleESDT:
        this.data.sftTransaction = fungibleData;
        this.data.nftTransaction = null;
        this.data.tokenTransaction = null;
        break;
      default:
        break;
    }

    this.notifyDataUpdate();
  }

  public get currentScreenIndex() {
    return this.data.commonData.currentIndex;
  }

  protected async setupEventListeners() {
    if (!this.eventBus) {
      return;
    }

    this.subscribeToEventBus(SignEventsEnum.CLOSE, this.handleCloseEvent);
  }
}
