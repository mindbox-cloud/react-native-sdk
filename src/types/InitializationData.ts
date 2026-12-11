/**
 * A request of the SDK for an authentication ticket.
 */
export type TicketRequest = Readonly<Record<string, never>>

/**
 * Returns a Mindbox authentication ticket of the current customer or null.
 * The SDK calls it each time it needs a ticket and never stores the result.
 * A non-empty string is used as the ticket. null, an empty string, an error
 * or no answer in time means there is no ticket. A thrown error is passed to
 * the native SDK, which writes its text to the log.
 */
export type TicketProvider = (request: TicketRequest) => Promise<string | null> | string | null

export type InitializationData = {
  domain: string
  endpointId: string
  subscribeCustomerIfCreated?: boolean
  shouldCreateCustomer?: boolean
  previousInstallId?: string
  previousUuid?: string
  operationsDomain?: string
  /**
   * Android only, ignored on iOS. Specifies whether the app versionCode is included
   * in the app version reported to Mindbox. When false, only versionName is reported.
   * Default value is true.
   */
  shouldIncludeVersionCode?: boolean
  /**
   * Turns off collection of the device tracking identifier
   * (GAID from Google Mobile Services, OAID from Huawei Mobile Services) that the SDK otherwise
   * reports to Mindbox together with the application events. Pass true to stop the collection.
   * On iOS, true stops setAdvertisingIdentifier from passing the IDFA and clears the one sent earlier.
   * This is the only supported way to opt out: removing the AD_ID permission affects the whole app
   * and does not stop OAID collection. The SDK never requests a runtime permission for it, and
   * RuStore provides no tracking identifier. The value is applied on every initialization, so it
   * can be turned on or off in a later app version. A changed value takes effect once initialize
   * has run in that version; native work started earlier (push services set up at app start,
   * background token refresh) still uses the previous value.
   * Default value is false (the identifier is collected).
   */
  disableTrackingIds?: boolean
  /**
   * Returns an authentication ticket for personalized in-apps.
   * A call of initialize without it keeps the current provider.
   */
  ticketProvider?: TicketProvider
}
