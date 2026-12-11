import { EmitterSubscription, NativeEventEmitter, NativeModules, Platform } from 'react-native'

import type { InitializationData, ExecuteSyncOperationPayload, ExecuteAsyncOperationPayload, TicketProvider } from './types'
import type { InAppCallback } from './InAppCallback'

import { LogLevel } from './LogLevel'

const { MindboxSdk: MindboxSdkNative, MindboxJsDelivery } = NativeModules

class MindboxSdkClass {
  private _initialized: boolean
  private _initializing: boolean
  private _callbacks: Array<() => void>
  private _disableTrackingIds?: boolean
  private _pendingAdvertisingIdentifier?: string | null
  private _mindboxJsDeliveryEvents: NativeEventEmitter
  private _emitterSubscribtion?: EmitterSubscription
  private _ticketProvider?: TicketProvider
  private _ticketSubscription?: EmitterSubscription
  private readonly _prefix: string = '[RN]'

  constructor() {
    this._initialized = false
    this._initializing = false
    this._callbacks = []
    this._mindboxJsDeliveryEvents = new NativeEventEmitter(MindboxJsDelivery)
  }

  /**
   * @name initialized
   * @type {boolean}
   * @description Is MindboxSdk already initialized.
   */
  get initialized() {
    return this._initialized
  }

  /**
   * @name subscribedForPushClickedEvent
   * @type {boolean}
   * @description Is there any subscription on push notification tapped.
   */
  get subscribedForPushClickedEvent() {
    return !!this._emitterSubscribtion
  }

  public registerInAppCallbacks(callbacks: Array<InAppCallback>) {
    let customCallback: InAppCallback | undefined
    const callbackNames = callbacks.map((callback) => {
      const name = callback.getName()
      switch (name) {
        case 'urlInAppCallback': {
          break
        }
        case 'copyPayloadInAppCallback': {
          break
        }
        case 'emptyInAppCallback': {
          break
        }
        default: {
          customCallback = callback
        }
      }
      return name
    })
    this._mindboxJsDeliveryEvents.addListener('Click', (event) => {
      customCallback?.onInAppClick(event.id, event.redirectUrl, event.payload)
    })
    this._mindboxJsDeliveryEvents.addListener('Dismiss', (event) => {
      customCallback?.onInAppDismissed(event.id)
    })
    MindboxSdkNative.registerCallbacks(callbackNames)
  }

  /**
   * @name initialize
   * @description Initialization of MindboxSdk. It is recommended to do this on app's launch. You can call this method multiple times to set new configuration params.
   * @param {InitializationData} initializationData Initialization data
   *
   * @example
   * await MindboxSdk.initialize({
   *   domain: 'your-domain.example.com',
   *   endpointId: 'your-endpoint-id-here',
   *   subscribeCustomerIfCreated: true,
   *   shouldCreateCustomer: true,
   *   previousInstallId: '',
   *   previousUuid: '',
   *   operationsDomain: 'anonymizer.example.com',
   *   shouldIncludeVersionCode: false, // Android only (ignored on iOS). Default value is true
   *   disableTrackingIds: true, // Default value is false
   * });
   */
  public async initialize(initializationData: InitializationData) {
    if (this._initializing) {
      console.warn('MindboxSdk is already initializing')
      return
    }

    this._initializing = true

    if (!initializationData || typeof initializationData !== 'object') {
      this._initializing = false
      throw new Error('Wrong initialization data!')
    }

    const { domain, endpointId, subscribeCustomerIfCreated, shouldCreateCustomer, previousInstallId, previousUuid, operationsDomain, shouldIncludeVersionCode, disableTrackingIds, ticketProvider } = initializationData

    if (!domain || !endpointId) {
      this._initializing = false
      throw new Error('Wrong initialization data!')
    }

    const payload: Omit<InitializationData, 'ticketProvider'> & { hasTicketProvider?: boolean } = {
      domain,
      endpointId,
    }

    if (typeof shouldCreateCustomer !== 'undefined') {
      payload.shouldCreateCustomer = shouldCreateCustomer
    }

    if (typeof subscribeCustomerIfCreated !== 'undefined') {
      payload.subscribeCustomerIfCreated = subscribeCustomerIfCreated
    }

    if (typeof previousInstallId !== 'undefined' && previousInstallId.length > 0) {
      payload.previousInstallId = previousInstallId
    }

    if (typeof previousUuid !== 'undefined' && previousUuid.length > 0) {
      payload.previousUuid = previousUuid
    }

    if (typeof operationsDomain !== 'undefined' && operationsDomain.length > 0) {
      payload.operationsDomain = operationsDomain
    }

    if (typeof shouldIncludeVersionCode !== 'undefined') {
      payload.shouldIncludeVersionCode = shouldIncludeVersionCode
    }

    if (typeof disableTrackingIds !== 'undefined') {
      payload.disableTrackingIds = disableTrackingIds
    }

    this._disableTrackingIds = disableTrackingIds === true
    const pendingAdvertisingIdentifier = this._pendingAdvertisingIdentifier
    this._pendingAdvertisingIdentifier = undefined

    try {
      if (Platform.OS === 'ios') {
        if (this._disableTrackingIds) {
          MindboxSdkNative.setAdvertisingIdentifier?.(null)
        } else if (pendingAdvertisingIdentifier !== undefined) {
          MindboxSdkNative.setAdvertisingIdentifier?.(pendingAdvertisingIdentifier)
        }
      }

      if (typeof ticketProvider === 'function') {
        this._ticketProvider = ticketProvider
        if (!this._ticketSubscription) {
          this._ticketSubscription = this._mindboxJsDeliveryEvents.addListener('ticketRequested', (event) => {
            this._resolveTicket(event?.requestId)
          })
        }
        payload.hasTicketProvider = true
      }

      const payloadString = JSON.stringify(payload)
      this._initialized = await MindboxSdkNative.initialize(payloadString)
      this._initializing = false
      this.writeNativeLog('Init in RN ', LogLevel.INFO)

      for (let i = 0; i < this._callbacks.length; i++) {
        this._callbacks[i]()
      }

      this._callbacks = []
    } catch (error) {
      this._initializing = false
      throw error
    }
  }

  private async _resolveTicket(requestId?: string) {
    if (!requestId) {
      return
    }
    this.writeNativeLog('Handle event ticketRequested', LogLevel.INFO)
    let ticket: string | null = null
    try {
      const value = await this._ticketProvider?.({})
      if (typeof value === 'string') {
        if (value.length > 0) {
          ticket = value
        } else {
          this.writeNativeLog('Ticket provider returned an empty string. Return no ticket', LogLevel.INFO)
        }
      } else if (value !== null && value !== undefined) {
        this.writeNativeLog(`Ticket provider returned a ${typeof value}. Return no ticket`, LogLevel.ERROR)
      }
    } catch (error) {
      this.writeNativeLog(`Ticket provider failed with ${error instanceof Error ? error.name : typeof error}. Pass the error to the SDK`, LogLevel.ERROR)
      MindboxSdkNative.rejectTicket(requestId, error instanceof Error ? `${error.name}: ${error.message}` : String(error))
      return
    }
    MindboxSdkNative.resolveTicket(requestId, ticket)
  }

  /**
   * @name getDeviceUUID
   * @description Requires a callback that will return device UUID.
   * @param {function(deviceUUID: String): void} callback Callback will return device UUID
   *
   * @example
   * MindboxSdk.getDeviceUUID((uuid: string) => { ... });
   */
  public getDeviceUUID(callback: (deviceUUID: string) => void) {
    if (!callback || typeof callback !== 'function') {
      throw new Error('callback is required!')
    }

    const callbackHandler = () => {
      MindboxSdkNative.getDeviceUUID().then((deviceUUID: string) => callback(deviceUUID))
    }

    if (this._initialized) {
      callbackHandler()
    } else {
      this._callbacks.push(callbackHandler)
    }
  }

  /**
   * @name getToken
   * @description Requires a callback that will return FMS (Android) / APNS (iOS) token.
   * @param {function(token: String): void} callback Callback will return FMS (Android) / APNS (iOS) token
   * @deprecated since version 2.12.0. Use getTokens
   * @example
   * MindboxSdk.getToken((token: string) => { ... });
   */
  public getToken(callback: (token: string) => void) {
    if (!callback || typeof callback !== 'function') {
      throw new Error('callback is required!')
    }

    const callbackHandler = () => {
      let promise = null

      switch (Platform.OS) {
        case 'ios':
          promise = MindboxSdkNative.getAPNSToken()
          break

        case 'android':
          promise = MindboxSdkNative.getFMSToken()
          break

        default:
          promise = MindboxSdkNative.getAPNSToken()
          break
      }

      promise.then((token: string) => callback(token))
    }

    if (this._initialized) {
      callbackHandler()
    } else {
      this._callbacks.push(callbackHandler)
    }
  }
  /**
   * @name getTokens
   * @description Requires a callback that will return FMS (Android) / APNS (iOS) token .
   * method return jsin string like {"FCM":"token1","HMS":"token2","RuStore":"token3"}
   * @param {function(token: String): void} callback Callback will return FMS/HCM/RuStore (Android) / APNS (iOS) token
   * @example
   * MindboxSdk.getTokens((token: string) => { ... });
   */
  public getTokens(callback: (token: string) => void) {
    if (!callback || typeof callback !== 'function') {
      throw new Error('callback is required!')
    }

    const callbackHandler = () => {
      let promise = null
      promise = MindboxSdkNative.getTokens()
      promise.then((token: string) => callback(token))
    }

    if (this._initialized) {
      callbackHandler()
    } else {
      this._callbacks.push(callbackHandler)
    }
  }

  /**
   * @name updateToken
   * @description Updates your FMS/APNS token.
   * @param {String} token Your new fms/apns token
   * @deprecated since version 2.12.0. Use native methods
   * @example
   * await MindboxSdk.updateToken('your-fms/apns-token');
   */
  public async updateToken(token: string) {
    if (!token || typeof token !== 'string') {
      throw new Error('token is required!')
    }

    switch (Platform.OS) {
      case 'ios':
        try {
          await MindboxSdkNative.updateAPNSToken(token)
        } catch (error) {
          throw error
        }
        break

      case 'android':
        try {
          await MindboxSdkNative.updateFMSToken(token)
        } catch (error) {
          throw error
        }
        break

      default:
        try {
          await MindboxSdkNative.updateAPNSToken(token)
        } catch (error) {
          throw error
        }
        break
    }
  }

  /**
   * @name onPushClickReceived
   * @description Listens if push notification or push notification button were pressed.
   * @param {function(pushUrl: String, pushPayload: String): void} callback Callback will return push notification link or push notification button link
   *
   * @example
   * MindboxSdk.onPushClickReceived((pushClickRecievedData: string) => { ... });
   */
  public onPushClickReceived(callback: (pushUrl: string | null, pushPayload: string | null) => void) {
    if (!callback || typeof callback !== 'function') {
      this.writeNativeLog('PushClick callback is not set', LogLevel.ERROR)
      throw new Error('callback is required!')
    }

    this.removeOnPushClickReceived()
    this.writeNativeLog(`Set push click listener`, LogLevel.INFO)
    this._emitterSubscribtion = this._mindboxJsDeliveryEvents.addListener('pushNotificationClicked', (dataString: string) => {
      const data = JSON.parse(dataString)
      callback(data.pushUrl || null, data.pushPayload || null)
    })
    if (Platform.OS === 'android') {
      this.writeNativeLog('Register push click listener for android', LogLevel.INFO)
      MindboxSdkNative.onPushClickedIsRegistered(true)
    }
  }

  /**
   * @name removeOnPushClickReceived
   * @description Removes onPushClickReceived subscribtion and event listener.
   *
   * @example
   * MindboxSdk.removeOnPushClickReceived();
   */
  public removeOnPushClickReceived() {
    if (this._emitterSubscribtion) {
      this._emitterSubscribtion.remove()
      this._emitterSubscribtion = undefined
      if (Platform.OS === 'android') {
        MindboxSdkNative.onPushClickedIsRegistered(false)
      }
    }
  }

  /**
   * @name executeAsyncOperation
   * @description Makes request to backend API without waiting any response.
   * @param {ExecuteAsyncOperationPayload} payload Payload with data
   * @param {String} payload.operationSystemName System name of the async operation
   * @param {Object} payload.operationBody Data for operation. Will be passed to the backed API
   *
   * @example
   * MindboxSdk.executeAsyncOperation({
   *   operationSystemName: '--YOUR SYSTEM NAME HERE--',
   *   operationBody: { ... },
   * });
   */
  public executeAsyncOperation(payload: ExecuteAsyncOperationPayload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('payload is required!')
    }

    const { operationSystemName, operationBody } = payload

    if (!operationSystemName || typeof operationSystemName !== 'string') {
      throw new Error('operationSystemName is required and must be a string!')
    }

    if (!operationBody || typeof operationBody !== 'object') {
      throw new Error('operationBody is required!')
    }

    const jsonStringPayload = JSON.stringify(operationBody)

    MindboxSdkNative.executeAsyncOperation(operationSystemName, jsonStringPayload)
  }

  /**
   * @name executeSyncOperation
   * @description Makes request to backend API and waits response.
   * @param {ExecuteSyncOperationPayload} payload Payload with data
   * @param {String} payload.operationSystemName System name of the async operation
   * @param {Object} payload.operationBody Data for operation. Will be passed to the backed API
   * @param {function(data: ExecuteSyncOperationSuccess): void} payload.onSuccess Callback will return data in case of successfull request
   * @param {function(error: ExecuteSyncOperationError): void} payload.onError Callback will return error data in case of unsuccessfull request
   *
   * @example
   * MindboxSdk.executeSyncOperation({
   *   operationSystemName: '--YOUR SYSTEM NAME HERE--',
   *   operationBody: { ... },
   *   onSuccess: (data) => { ... },
   *   onError: (error) => { ... },
   * });
   */
  public executeSyncOperation(payload: ExecuteSyncOperationPayload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('payload is required!')
    }

    const { operationSystemName, operationBody, onSuccess, onError } = payload

    if (!operationSystemName || typeof operationSystemName !== 'string') {
      throw new Error('operationSystemName is required and must be a string!')
    }

    if (!operationBody || typeof operationBody !== 'object') {
      throw new Error('operationBody is required!')
    }

    if (!onSuccess || typeof onSuccess !== 'function') {
      throw new Error('onSuccess callback is required!')
    }

    if (onError && typeof onError !== 'function') {
      throw new Error('onError callback must be a function!')
    }

    const jsonStringPayload = JSON.stringify(operationBody)

    MindboxSdkNative.executeSyncOperation(operationSystemName, jsonStringPayload).then((data: string) => {
      const response = JSON.parse(data)

      if (response.type && ['MindboxError', 'NetworkError', 'InternalError'].includes(response.type)) {
        onError(response)
      } else {
        onSuccess(response)
      }
    })
  }

  /**
   * Method for managing sdk logging
   *
   * @param level - is used for showing Mindbox logs starts from [LogLevel]. Default
   * is [LogLevel.WARN]. [LogLevel.NONE] turns off all logs.
   */
  public setLogLevel(level: LogLevel) {
    MindboxSdkNative.setLogLevel(level)
  }

  /**
   * Returns SDK version
   */
  public getSdkVersion(callback: (sdkVersion: string) => void) {
    return MindboxSdkNative.getSdkVersion().then((version: string) => callback(version))
  }

  /**
   * This method is kept for backward compatibility. The `granted` argument is ignored.
   * The SDK reads the current system authorization status and, if it differs
   * from the last known value, sends an update to the backend.
   *
   * @param granted current permission status
   * @deprecated Use `refreshNotificationPermissionStatus()` instead.
   */
  public updateNotificationPermissionStatus(granted: Boolean) {
    console.warn(`updateNotificationPermissionStatus(granted=${String(granted)}) is deprecated. Use refreshNotificationPermissionStatus instead.`)
    return MindboxSdkNative.refreshNotificationPermissionStatus()
  }

  /**
   * Checks the current system authorization status for push notifications
   * and reports any changes to Mindbox.
   *
   * @example
   * MindboxSdk.refreshNotificationPermissionStatus()
   */
  public refreshNotificationPermissionStatus() {
    return MindboxSdkNative.refreshNotificationPermissionStatus()
  }

  /**
   * Passes the app's advertising identifier (IDFA) to Mindbox. iOS only, does nothing on Android.
   *
   * The SDK does not read the IDFA itself: call this method at launch and on every return to the
   * foreground. `null`, an empty string or zeros mean there is no tracking consent and clear the
   * IDFA sent earlier. The IDFA is sent only if the app's `PrivacyInfo.xcprivacy` declares the
   * Mindbox tracking host. A value set before `initialize` is held and passed on by `initialize`
   * once `disableTrackingIds` is known.
   *
   * @param identifier the IDFA, or `null` when tracking is not authorized
   *
   * @example
   * MindboxSdk.setAdvertisingIdentifier(idfa)
   */
  public setAdvertisingIdentifier(identifier: string | null) {
    if (Platform.OS !== 'ios') {
      return
    }

    if (this._disableTrackingIds === undefined) {
      this._pendingAdvertisingIdentifier = identifier
      return
    }

    MindboxSdkNative.setAdvertisingIdentifier(this._disableTrackingIds ? null : identifier)
  }

  /**
   * Writes a log message to the native Mindbox logging system.
   *
   * Usage example:
   *
   *  MindboxSdk..writeNativeLog(
   *     message: "This is a debug message",
   *     logLevel: LogLevel.DEBUG,
   *  );
   *
   * @param message: The message to be logged.
   * @param logLevel: The severity level of the log message [LogLevel].
   */
  public writeNativeLog(message: String, logLevel: LogLevel) {
    const prefixedMessage = `${this._prefix} ${message}`
    return MindboxSdkNative.writeNativeLog(prefixedMessage, logLevel)
  }
}

const MindboxSdk = new MindboxSdkClass()

export default MindboxSdk

export { LogLevel } from './LogLevel'

export { InAppCallback, CopyPayloadInAppCallback, EmptyInAppCallback, UrlInAppCallback } from './InAppCallback'

export { MindboxEmbeddedBlock } from './MindboxEmbeddedBlock'

export type { MindboxEmbeddedBlockProps } from './MindboxEmbeddedBlock'

export type { TicketProvider, TicketRequest } from './types'

export { MindboxEmbeddedBlockFailReason } from './MindboxEmbeddedBlockFailReason'

export { MindboxEmbeddedBlockLoadingStrategy } from './MindboxEmbeddedBlockLoadingStrategy'
