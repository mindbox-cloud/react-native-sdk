import { NativeEventEmitter, NativeModules } from 'react-native'
import { sendClickToClientGate } from './ClientGateClick'

interface ClientGatePushClick {
  messageId: string
  occurredAtUtc: string
}

const { NotificationModule } = NativeModules

const sendPendingClicks = async (): Promise<void> => {
  const clicks: ClientGatePushClick[] = await NotificationModule.takeClientGatePushClicks()
  await Promise.all(clicks.map(({ messageId, occurredAtUtc }) => sendClickToClientGate(messageId, occurredAtUtc)))
}

export const registerClientGateBackgroundHandlers = (): void => {}

export const subscribeToClientGatePushes = (): (() => void) => {
  const subscription = new NativeEventEmitter(NotificationModule).addListener(
    'clientGatePushClicked',
    sendPendingClicks
  )
  sendPendingClicks()

  return () => subscription.remove()
}
