import { safeWindow } from 'constants/window.constants';
import { Address, Message, Transaction } from 'lib/sdkCore';
import {
  WindowProviderRequestEnums,
  WindowProviderResponseEnums,
  RequestMessageType,
  RequestPayloadType
} from 'lib/sdkWebWalletCrossWindowProvider';
import { getAccountProvider } from 'providers/helpers/accountProvider';
import { createHandshakeSession } from 'providers/strategies/WebviewProviderStrategy/WebviewClient/helpers/createHandshakeSession';
import { accountSelector } from 'store/selectors/accountSelectors';
import { networkSelector } from 'store/selectors/networkSelectors';
import { getStore } from 'store/store';
import {
  isLoginTokenMessage,
  isLoginTokenMessageForOrigin
} from './helpers/isLoginTokenMessageForOrigin';
import { normalizeAllowedOrigins } from './helpers/normalizeAllowedOrigins';

const LOGIN_TOKEN_ORIGIN_MISMATCH_ERROR =
  'Login token origin does not match the requesting origin';

type MessageHandler = (event: MessageEvent) => void;

type MessageEventType = {
  event: MessageEvent<MessageType>;
};

type MessageType =
  | RequestMessageType
  | { type: 'cancelAction'; payload: null }
  | {
      type: WindowProviderResponseEnums.cancelResponse;
      payload: null;
    };

export type WebviewClientPropsType = {
  onLoginCancelled: () => Promise<void>;
  allowedOrigins: string[];
};

export class WebviewClient {
  private readonly handlers: Map<string, MessageHandler> = new Map();
  private get store() {
    return getStore();
  }

  // child frames whose login is waiting for the host's signature
  private readonly pendingLogins = new Set<MessageEventSource>();
  private readonly handleLoginCancelled: () => Promise<void>;
  private readonly allowedOrigins: Set<string>;
  // login and signing requests are handled one at a time
  private pendingRequest: Promise<unknown> = Promise.resolve();

  constructor({ onLoginCancelled, allowedOrigins }: WebviewClientPropsType) {
    this.handleMessage = this.handleMessage.bind(this);
    this.handleLoginCancelled = onLoginCancelled;
    this.allowedOrigins = normalizeAllowedOrigins(allowedOrigins);

    if (this.allowedOrigins.size === 0) {
      console.error(
        'WebviewClient: no valid allowedOrigins configured. All requests from embedded dApps will be ignored.'
      );
    }
  }

  public startListening() {
    safeWindow.addEventListener('message', this.handleMessage);
  }

  public stopListening() {
    safeWindow.removeEventListener('message', this.handleMessage);
  }

  public registerEvent(type: string, handler: MessageHandler) {
    this.handlers.set(type, handler);
  }

  public unregisterEvent(type: string) {
    this.handlers.delete(type);
  }

  private isTrustedSender(event: MessageEvent) {
    try {
      const source = event.source as Window | null;
      const isDirectChildFrame =
        Boolean(source) &&
        source !== safeWindow &&
        source?.parent === safeWindow;

      return isDirectChildFrame && this.allowedOrigins.has(event.origin);
    } catch {
      return false;
    }
  }

  // Embedded dApps cancel through the trusted-sender path; these are the wallets
  private getWalletOrigins(): Set<string> {
    const origins = new Set<string>();

    const { walletAddress, iframeWalletAddress } = networkSelector(
      this.store.getState()
    );

    [walletAddress, iframeWalletAddress].forEach((walletUrl) => {
      if (!walletUrl) {
        return;
      }

      try {
        origins.add(new URL(walletUrl).origin);
      } catch {
        // a malformed wallet url simply contributes no origin
      }
    });

    return origins;
  }

  // the extension posts from this page; a web wallet from a window this page opened or embeds
  private isWalletCancel(event: MessageEvent) {
    try {
      const source = event.source as Window | null;

      if (!source) {
        return false;
      }

      if (source === safeWindow) {
        return event.origin === safeWindow.location?.origin;
      }

      const isWalletWindow =
        source.opener === safeWindow || source.parent === safeWindow;

      return isWalletWindow && this.getWalletOrigins().has(event.origin);
    } catch {
      return false;
    }
  }

  private resolveTargetOrigin(event: MessageEvent): string | null {
    return this.allowedOrigins.has(event.origin) ? event.origin : null;
  }

  private respond(event: MessageEvent, response: unknown) {
    const targetOrigin = this.resolveTargetOrigin(event);

    if (!targetOrigin) {
      console.warn(
        `WebviewClient: refused to respond to untrusted origin "${event.origin}"`
      );
      return;
    }

    event.source?.postMessage(response, { targetOrigin });
  }

  private async handleMessage(event: MessageEvent<MessageType>) {
    const type = event.data?.type;

    const isWalletCancelMessage =
      (type === WindowProviderResponseEnums.cancelResponse ||
        type === 'cancelAction') &&
      this.isWalletCancel(event);

    if (!isWalletCancelMessage && !this.isTrustedSender(event)) {
      const isKnownRequest =
        typeof type === 'string' &&
        (this.handlers.has(type) ||
          Object.values<string>(WindowProviderRequestEnums).includes(type));

      if (isKnownRequest) {
        console.warn(
          `WebviewClient: ignored "${type}" from untrusted origin "${event.origin}"`
        );
      }

      return;
    }

    if (typeof type === 'string' && this.handlers.has(type)) {
      const handler = this.handlers.get(type);
      return handler?.(event);
    }

    switch (type) {
      case WindowProviderRequestEnums.finalizeHandshakeRequest:
        this.handshake({ event });
        break;
      case WindowProviderRequestEnums.signMessageRequest: {
        const { payload } = event.data;
        this.enqueue(() => this.signMessage({ event, payload }));
        break;
      }
      case WindowProviderRequestEnums.loginRequest: {
        const { payload } = event.data;
        this.enqueue(() => this.login({ event, payload }));
        break;
      }
      case WindowProviderRequestEnums.signTransactionsRequest:
        this.enqueue(() => this.signTransactions({ event }));
        break;
      case WindowProviderResponseEnums.cancelResponse: // sent by web-wallet CrossWindow provider
      case 'cancelAction': // sent by Extension provider
        if (this.pendingLogins.size > 0) {
          await this.handleLoginCancelled();
        }
        break;
      default:
        break;
    }
  }

  private enqueue(request: () => Promise<void>) {
    const next = this.pendingRequest.then(request, request);
    this.pendingRequest = next.catch(() => undefined);
    return next;
  }

  private async login({
    event,
    payload
  }: MessageEventType & { payload: RequestPayloadType['LOGIN_REQUEST'] }) {
    const loginToken = payload?.token;

    if (!loginToken || typeof loginToken !== 'string') {
      return;
    }

    const { address } = accountSelector(this.store.getState());

    // Message format needed for token generation
    const message = `${address}${loginToken}`;

    if (
      !isLoginTokenMessageForOrigin({ address, message, origin: event.origin })
    ) {
      this.respond(event, {
        type: WindowProviderResponseEnums.loginResponse,
        payload: { error: LOGIN_TOKEN_ORIGIN_MISMATCH_ERROR }
      });
      return;
    }

    const loginSource = event.source;

    if (loginSource) {
      this.pendingLogins.add(loginSource);
    }

    try {
      const provider = getAccountProvider();

      const messageToSign = new Message({
        address: new Address(address),
        data: new Uint8Array(Buffer.from(message))
      });

      const signedMessage = await provider.signMessage(messageToSign);
      const signature = signedMessage?.signature ?? '';

      this.respond(event, {
        type: WindowProviderResponseEnums.loginResponse,
        payload: {
          data: {
            address,
            signature: Buffer.from(signature).toString('hex')
          }
        }
      });
    } catch {
      if (loginSource && this.pendingLogins.has(loginSource)) {
        await this.handleLoginCancelled();
        this.respond(event, {
          type: WindowProviderResponseEnums.cancelResponse,
          payload: null
        });
      }
    } finally {
      if (loginSource) {
        this.pendingLogins.delete(loginSource);
      }
    }
  }

  private handshake({ event }: MessageEventType) {
    const handshakeSession = createHandshakeSession();

    this.respond(event, {
      type: WindowProviderResponseEnums.finalizeHandshakeResponse,
      payload: { data: handshakeSession }
    });
  }

  private async signMessage({
    event,
    payload
  }: MessageEventType & {
    payload: RequestPayloadType['SIGN_MESSAGE_REQUEST'];
  }) {
    const { address } = accountSelector(this.store.getState());
    const message = payload?.message;

    if (typeof message !== 'string') {
      this.respond(event, {
        type: WindowProviderResponseEnums.signMessageResponse,
        payload: { error: 'Could not sign message' }
      });
      return;
    }

    if (
      isLoginTokenMessage(message, address) &&
      !isLoginTokenMessageForOrigin({ address, message, origin: event.origin })
    ) {
      this.respond(event, {
        type: WindowProviderResponseEnums.signMessageResponse,
        payload: { error: LOGIN_TOKEN_ORIGIN_MISMATCH_ERROR }
      });
      return;
    }

    try {
      const messageToSign = new Message({
        address: new Address(address),
        data: new Uint8Array(Buffer.from(message))
      });

      const provider = getAccountProvider();
      const signedMessage = await provider.signMessage(messageToSign);
      const signature = signedMessage?.signature ?? '';

      this.respond(event, {
        type: WindowProviderResponseEnums.signMessageResponse,
        payload: {
          data: {
            signature: Buffer.from(signature).toString('hex'),
            status: 'signed'
          }
        }
      });
    } catch (error) {
      console.error('Could not sign message', error);
      this.respond(event, {
        type: WindowProviderResponseEnums.signMessageResponse,
        payload: { error: 'Could not sign message' }
      });
    }
  }

  private async signTransactions({ event }: MessageEventType) {
    const provider = getAccountProvider();
    const { payload } = event.data;

    if (!Array.isArray(payload)) {
      return;
    }

    try {
      const transactions = payload.map((plainTransactionObject) =>
        Transaction.newFromPlainObject(plainTransactionObject)
      );

      // the signing panel shows the embedded dApp as the one asking
      const signedTx = await provider.signTransactions(transactions, {
        origin: event.origin
      });
      this.respond(event, {
        type: WindowProviderResponseEnums.signTransactionsResponse,
        payload: {
          data: signedTx.map((tx) => tx.toPlainObject())
        }
      });
    } catch (error) {
      console.error('Could not sign transactions', error);
      this.respond(event, {
        type: WindowProviderResponseEnums.signTransactionsResponse,
        payload: { error: 'Could not sign transactions' }
      });
    }
  }
}
