import Foundation
import React
import UserNotifications

@objc(NotificationModule)
class NotificationModule: RCTEventEmitter {

  static let suiteName = "group.cloud.Mindbox.com.mindbox.exampleRN"
  static let newNotification = Notification.Name("exampleApp.newNotification")
  static let clientGatePushClicked = Notification.Name("exampleApp.clientGatePushClicked")

  private static var clientGatePushClicks: [[String: String]] = []

  static func storeClientGatePushClick(_ response: UNNotificationResponse) {
    guard response.actionIdentifier != UNNotificationDismissActionIdentifier,
          let messageId = response.notification.request.content.userInfo["messageId"] as? String,
          !messageId.isEmpty else {
      return
    }
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    clientGatePushClicks.append(["messageId": messageId, "occurredAtUtc": formatter.string(from: Date())])
    NotificationCenter.default.post(name: clientGatePushClicked, object: nil)
  }

  override static func requiresMainQueueSetup() -> Bool {
    return true
  }

  override func supportedEvents() -> [String]! {
    return ["newNotification", "clientGatePushClicked"]
  }

  // send notification data to RN
  @objc func getNotifications(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    let userDefaults = UserDefaults(suiteName: "group.cloud.Mindbox.com.mindbox.exampleRN")
    let notificationsJson = userDefaults?.string(forKey: "notifications") ?? "[]"
    resolve(notificationsJson)
  }

  //clear notifications data on native part
  @objc func clearNotifications(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    let userDefaults = UserDefaults(suiteName: NotificationModule.suiteName)
    userDefaults?.removeObject(forKey: "notifications")
    userDefaults?.synchronize()
    resolve(nil)
  }

  @objc func takeClientGatePushClicks(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      resolve(NotificationModule.clientGatePushClicks)
      NotificationModule.clientGatePushClicks = []
    }
  }

  override func startObserving() {
    NotificationCenter.default.addObserver(self,
                                           selector: #selector(notifyReactNative),
                                           name: NotificationModule.newNotification,
                                           object: nil)
    NotificationCenter.default.addObserver(self,
                                           selector: #selector(notifyClientGatePushClicked),
                                           name: NotificationModule.clientGatePushClicked,
                                           object: nil)
  }

  override func stopObserving() {
    NotificationCenter.default.removeObserver(self, name: NotificationModule.newNotification, object: nil)
    NotificationCenter.default.removeObserver(self, name: NotificationModule.clientGatePushClicked, object: nil)
  }

  // send event about new notification
  @objc func notifyReactNative() {
    sendEvent(withName: "newNotification", body: nil)
  }

  @objc func notifyClientGatePushClicked() {
    sendEvent(withName: "clientGatePushClicked", body: nil)
  }
}
