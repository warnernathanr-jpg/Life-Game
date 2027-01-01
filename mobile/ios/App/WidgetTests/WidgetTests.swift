import SwiftUI
import XCTest

/// Draws every widget to a picture (kept by the iPhone app workflow) and checks the parts that don't need a screen.
final class WidgetTests: XCTestCase {
    private let state = WidgetState(
        today: "2027-01-02",
        tasks: [
            .init(id: "1", title: "Drink a glass of water", icon: "glass-water", coins: 10),
            .init(id: "2", title: "Eat a healthy meal with plenty of greens", icon: "salad", coins: 25, slot: "night", slotLabel: "Night"),
            .init(id: "3", title: "Read 10 pages", icon: "an-icon-from-the-future", coins: 100),
            .init(id: "4", title: "Fourth", icon: "book-open", coins: 10),
        ],
        done: 2, total: 6, coinsToday: 45, balance: 12480, focusMinutes: 40, cityName: "Maple Bay", population: 1284)

    func testReadsWhatTheWebsiteSends() throws {
        let json = #"{"today":"2027-01-02","tasks":[{"id":"a","title":"Walk","icon":"footprints","coins":10,"slot":null,"slotLabel":null}],"#
            + #""done":1,"total":2,"coinsToday":20,"balance":-5,"focusMinutes":0,"cityName":null,"population":4,"somethingNew":1}"#
        let state = try JSONDecoder().decode(WidgetState.self, from: Data(json.utf8))
        XCTAssertEqual(state.tasks.first?.title, "Walk")
        XCTAssertNil(state.tasks.first?.slot)
        XCTAssertEqual(state.balance, -5)
    }

    func testLinks() {
        let focus = WidgetLink("focus", minutes: 45)
        XCTAssertEqual(WidgetLink(url: focus.url), focus)
        XCTAssertEqual(focus.path, "/focus?minutes=45")
        XCTAssertEqual(WidgetLink(url: WidgetLink("tasks").url)?.path, "/tasks")
        XCTAssertNil(WidgetLink(url: URL(string: "lifecity://settings")!))
        XCTAssertNil(WidgetLink(url: URL(string: "https://tasks/")!))
    }

    func testIconsAreInTheBundle() {
        for name in ["coins", "circle-check", "glass-water", "infinity", "user-round", "cloud-sun", "party-popper", "list-checks", "house"] {
            XCTAssertTrue(Icon.exists(name), name)
        }
    }

    @MainActor
    func testDrawEveryWidget() throws {
        var done = state
        done.tasks = []
        done.done = 6
        let picture = UIGraphicsImageRenderer(size: CGSize(width: 390, height: 420)).image { context in
            UIColor.systemGreen.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 390, height: 420))
            UIColor.systemTeal.setFill()
            context.fill(CGRect(x: 95, y: 110, width: 200, height: 200))
        }
        let sheet = VStack(alignment: .leading, spacing: 14) {
            row { TasksView(content: .ready(self.state), small: $0) }
            row { FocusView(content: .ready(self.state), small: $0) }
            row(CityBackground(picture: picture)) { CityView(content: .ready(self.state), small: $0, hasPicture: true) }
            row { GlanceView(content: .ready(self.state), small: $0) }
            row { TasksView(content: .ready(done), small: $0) }
            row { GlanceView(content: .ready(done), small: $0) }
            row { CityView(content: .ready(self.state), small: $0, hasPicture: false) }
            row { TasksView(content: .signedOut, small: $0) }
            row { FocusView(content: .stale, small: $0) }
        }
        .padding(20)
        .background(Color(hex: 0x7D6FB8))
        let renderer = ImageRenderer(content: sheet)
        renderer.scale = 2
        let image = try XCTUnwrap(renderer.uiImage)
        let attachment = XCTAttachment(image: image)
        attachment.name = "widgets"
        attachment.lifetime = .keepAlways
        add(attachment)
        if let folder = ProcessInfo.processInfo.environment["WIDGET_PICTURES"] {
            try XCTUnwrap(image.pngData()).write(to: URL(fileURLWithPath: folder).appendingPathComponent("widgets.png"))
        }
    }

    /// The medium and small size side by side, at the size of a 6.1" iPhone with iOS's own 16-point margins.
    private func row(_ background: some View = Palette.surface, @ViewBuilder _ content: @escaping (Bool) -> some View) -> some View {
        HStack(spacing: 14) {
            ForEach([false, true], id: \.self) { small in
                content(small)
                    .padding(16)
                    .frame(width: small ? 158 : 338, height: 158)
                    .background(background)
                    .clipShape(RoundedRectangle(cornerRadius: 23))
            }
        }
    }
}
