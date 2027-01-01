import Foundation

// Shared by the app and its widgets: what they keep in their common folder, and how widgets talk to the website.
// The website side is src/lib/widget.ts (what's sent) and src/app/api/widget/route.ts.

/// What a widget shows. Matches `WidgetView` in src/lib/widget.ts.
struct WidgetState: Codable, Equatable {
    struct Task: Codable, Equatable, Identifiable {
        var id: String
        var title: String
        var icon: String
        var coins: Int
        var slot: String?
        var slotLabel: String?
    }

    var today: String
    var tasks: [Task]
    var done: Int
    var total: Int
    var coinsToday: Int
    var balance: Int
    var focusMinutes: Int
    var cityName: String?
    var population: Int
}

/// The key that lets the widgets read and check off one player's tasks (create_widget_token in the database).
struct WidgetKey: Codable, Equatable {
    var userId: String
    var token: String
}

enum WidgetStore {
    static let site = URL(string: "https://www.lifecity.app")!

    /// The folder the app and the widgets share. Nil only when the app was signed without the App Group.
    static let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.app.lifecity")

    private static func read<T: Decodable>(_ type: T.Type, _ name: String) -> T? {
        guard let url = folder?.appendingPathComponent(name), let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }

    private static func write(_ data: Data?, _ name: String) {
        guard let url = folder?.appendingPathComponent(name) else { return }
        if let data {
            // Widgets also update while the phone is locked.
            try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } else {
            try? FileManager.default.removeItem(at: url)
        }
    }

    static var key: WidgetKey? { read(WidgetKey.self, "key.json") }
    static var state: WidgetState? { read(WidgetState.self, "state.json") }
    static var cityPicture: Data? { folder.flatMap { try? Data(contentsOf: $0.appendingPathComponent("city.jpg")) } }

    static func save(key: WidgetKey) { write(try? JSONEncoder().encode(key), "key.json") }
    static func save(state: WidgetState) { write(try? JSONEncoder().encode(state), "state.json") }
    static func save(cityPicture: Data) { write(cityPicture, "city.jpg") }

    static func clear() {
        for name in ["key.json", "state.json", "city.jpg"] { write(nil, name) }
    }

    enum Result {
        case signedOut
        case failed
        case fresh(WidgetState)
    }

    /// The latest state from the website.
    static func refresh() async -> Result { await send(method: "GET", body: nil) }

    /// Check a task off. Comes back with the state after it.
    static func complete(taskId: String, slot: String?) async -> Result {
        var body = ["taskId": taskId]
        if let slot { body["slot"] = slot }
        return await send(method: "POST", body: try? JSONEncoder().encode(body))
    }

    private static func send(method: String, body: Data?) async -> Result {
        guard let key else { return .signedOut }
        var request = URLRequest(url: site.appendingPathComponent("api/widget"), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.httpMethod = method
        request.httpBody = body
        request.setValue("Bearer \(key.token)", forHTTPHeaderField: "Authorization")
        if body != nil { request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              let status = (response as? HTTPURLResponse)?.statusCode else { return .failed }
        // Signed out, or someone else signed in, while this was on its way: drop the answer.
        guard self.key == key else { return self.key == nil ? .signedOut : .failed }
        if status == 401 {
            clear()
            return .signedOut
        }
        guard status == 200, let state = try? JSONDecoder().decode(WidgetState.self, from: data) else { return .failed }
        save(state: state)
        return .fresh(state)
    }
}

/// Where a tap on a widget leads. Widgets open the app with lifecity://tasks, lifecity://city or lifecity://focus?minutes=25.
struct WidgetLink: Equatable {
    static let pages = ["tasks", "city", "focus"]
    var page: String
    var minutes: Int?

    init(_ page: String, minutes: Int? = nil) {
        self.page = page
        self.minutes = minutes
    }

    /// Nil for anything that isn't one of our own links.
    init?(url: URL) {
        guard url.scheme == "lifecity", let host = url.host, Self.pages.contains(host) else { return nil }
        page = host
        let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
        minutes = query?.first { $0.name == "minutes" }?.value.flatMap { Int($0) }
    }

    var url: URL { URL(string: "lifecity://\(page)\(query)")! }
    /// The page on the website, e.g. "/focus?minutes=25".
    var path: String { "/\(page)\(query)" }
    private var query: String { minutes.map { "?minutes=\($0)" } ?? "" }
}
