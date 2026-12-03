import React, { useEffect } from 'react'
import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import HomeScreen from './screens/HomeScreen'
import PushNotificationScreen from './screens/PushNotificationScreen'
import NotificationCenterScreen from './screens/NotificationCenterScreen'
import { subscribeToClientGatePushes } from './utils/ClientGatePush'

const Stack = createNativeStackNavigator()

function App() {
  useEffect(() => subscribeToClientGatePushes(), [])

  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Home">
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="PushNotification" component={PushNotificationScreen} />
        <Stack.Screen name="NotificationCenter" component={NotificationCenterScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  )
}

export default App
