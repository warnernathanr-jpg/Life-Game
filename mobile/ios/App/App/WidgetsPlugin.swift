import Capacitor
import WidgetKit

/// Lets the website hand the home screen widgets what they need (src/lib/native-widgets.ts).
@objc(LifeCityWidgetsPlugin)
public class LifeCityWidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LifeCityWidgetsPlugin"
    public let jsName = "LifeCityWidgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disconnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reload", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCityPicture", returnType: CAPPluginReturnPromise)
    ]

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(WidgetStore.key.map { ["userId": $0.userId] } ?? [:])
    }

    @objc func connect(_ call: CAPPluginCall) {
        guard let userId = call.getString("userId"), let token = call.getString("token") else { return call.reject("Missing key") }
        WidgetStore.clear()
        WidgetStore.save(key: WidgetKey(userId: userId, token: token))
        guard WidgetStore.key != nil else { return call.reject("No shared folder") }
        finish(call)
    }

    @objc func disconnect(_ call: CAPPluginCall) {
        let token = WidgetStore.key?.token
        WidgetStore.clear()
        finish(call, token.map { ["token": $0] } ?? [:])
    }

    @objc func reload(_ call: CAPPluginCall) { finish(call) }

    @objc func setCityPicture(_ call: CAPPluginCall) {
        guard WidgetStore.key != nil, let jpeg = call.getString("jpeg").flatMap({ Data(base64Encoded: $0) }) else {
            return call.reject("No picture")
        }
        WidgetStore.save(cityPicture: jpeg)
        WidgetCenter.shared.reloadTimelines(ofKind: "city")
        call.resolve()
    }

    private func finish(_ call: CAPPluginCall, _ data: [String: String] = [:]) {
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve(data)
    }
}
