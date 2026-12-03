import {
  getInitialNotification,
  getMessaging,
  onMessage,
  onNotificationOpenedApp,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging'
import type { RemoteMessage } from '@react-native-firebase/messaging'
import notifee, { AndroidImportance, AndroidStyle, EventType } from '@notifee/react-native'
import type { Event } from '@notifee/react-native'
import { readClientGateMessageId, sendClickToClientGate } from './ClientGateClick'

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined

const displayPush = async (remoteMessage: RemoteMessage): Promise<void> => {
  const data = remoteMessage.data ?? {}
  const messageId = readClientGateMessageId(data)
  if (!messageId) {
    return
  }

  const channelId = await notifee.createChannel({
    id: 'client-gate',
    name: 'Client gate pushes',
    importance: AndroidImportance.HIGH,
  })
  const imageUrl = asString(data.imageUrl)

  await notifee.displayNotification({
    id: messageId,
    title: asString(data.title) ?? remoteMessage.notification?.title,
    body: asString(data.text) ?? remoteMessage.notification?.body,
    data: {
      messageId,
      clickUrl: asString(data.clickUrl) ?? '',
      payload: asString(data.payload) ?? '',
    },
    android: {
      channelId,
      pressAction: { id: 'default' },
      ...(imageUrl
        ? { largeIcon: imageUrl, style: { type: AndroidStyle.BIGPICTURE, picture: imageUrl } }
        : {}),
    },
  })
}

const displayPushInBackground = async (remoteMessage: RemoteMessage): Promise<void> => {
  if (remoteMessage.notification) {
    return
  }
  await displayPush(remoteMessage)
}

const sendClickOnPress = async ({ type, detail }: Event): Promise<void> => {
  if (type !== EventType.PRESS) {
    return
  }
  const messageId = readClientGateMessageId(detail.notification?.data)
  if (messageId) {
    await sendClickToClientGate(messageId)
  }
}

const sendClickForOpenedMessage = async (remoteMessage: RemoteMessage | null): Promise<void> => {
  const messageId = readClientGateMessageId(remoteMessage?.data)
  if (messageId) {
    await sendClickToClientGate(messageId)
  }
}

export const registerClientGateBackgroundHandlers = (): void => {
  setBackgroundMessageHandler(getMessaging(), displayPushInBackground)
  notifee.onBackgroundEvent(sendClickOnPress)
}

export const subscribeToClientGatePushes = (): (() => void) => {
  const messaging = getMessaging()
  const unsubscribeFromMessages = onMessage(messaging, displayPush)
  const unsubscribeFromPresses = notifee.onForegroundEvent(sendClickOnPress)
  const unsubscribeFromOpenedMessages = onNotificationOpenedApp(messaging, sendClickForOpenedMessage)
  getInitialNotification(messaging).then(sendClickForOpenedMessage)

  return () => {
    unsubscribeFromMessages()
    unsubscribeFromPresses()
    unsubscribeFromOpenedMessages()
  }
}
